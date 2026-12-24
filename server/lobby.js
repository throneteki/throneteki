import { Server as socketio } from 'socket.io';
import Socket from './socket.js';
import jwt from 'jsonwebtoken';
import _ from 'underscore';
import logger from './log.js';
import PendingGame from './pendinggame.js';
import GameRouter from './gamerouter.js';
import ServiceFactory from './services/ServiceFactory.js';
import User from './models/User.js';
import { sortBy } from './Array.js';
import { deckCardCodes } from './services/DeckService.js';
import { chatReportTarget, parseReport, reportResult, userReportTarget } from './reports.js';

const AltArtAdminUpdateMs = 1000;

const MaxChatMessageLength = 512;
const DayMs = 24 * 60 * 60 * 1000;

class Lobby {
    constructor(server, options = {}) {
        this.instance = options.instance;

        this.sockets = {};
        this.users = {};
        this.games = {};
        this.configService = options.configService || ServiceFactory.configService();
        this.messageService = options.messageService || ServiceFactory.messageService();
        this.cardService = options.cardService || ServiceFactory.cardService();
        this.deckService = options.deckService || ServiceFactory.deckService();
        this.eventService = options.eventService || ServiceFactory.eventService();
        this.userService = options.userService || ServiceFactory.userService(this.configService);
        this.altArtService =
            options.altArtService || ServiceFactory.altArtService(this.configService);
        this.reportService = options.reportService || ServiceFactory.reportService();
        this.nodesWaitingForCardData = new Set();
        this.router = options.router || new GameRouter();

        this.router.on('onGameClosed', this.onGameClosed.bind(this));
        this.router.on('onGameRematch', this.onGameRematch.bind(this));
        this.router.on('onPlayerLeft', this.onPlayerLeft.bind(this));
        this.router.on('onWorkerTimedOut', this.onWorkerTimedOut.bind(this));
        this.router.on('onNodeReconnected', this.onNodeReconnected.bind(this));
        this.router.on('onNodeReconnected', (nodeName, games) =>
            this.syncChatBans(nodeName, Object.values(games))
        );
        this.router.on('onWorkerStarted', this.onWorkerStarted.bind(this));
        this.router.on('onReport', this.onGameReport.bind(this));

        this.userService.on('onBlocklistChanged', this.onBlocklistChanged.bind(this));
        this.userService.on('onChatBanChanged', this.onChatBanChanged.bind(this));
        this.userService.on('onUserRenamed', this.onUserRenamed.bind(this));
        this.reportService.on('reportsChanged', () => this.broadcastReportCount());
        this.altArtService.on('altArtsSent', this.onAltArtsSent.bind(this));
        this.altArtService.on('altArtsChanged', this.onAltArtsSent.bind(this));
        this.altArtService.on('altArtGrantsChanged', () =>
            this.notifyAltArtAdmins('grants', 'altartgrantschanged')
        );
        this.altArtAdminUpdates = new Map();

        this.io = options.io || new socketio(server, { perMessageDeflate: false });
        this.io.use(this.handshake.bind(this));
        this.io.on('connection', this.onConnection.bind(this));

        this.messageService.on('messageDeleted', (messageId, user) => {
            for (let socket of Object.values(this.sockets)) {
                if (socket.user === user || (socket.user && socket.user.hasUserBlocked(user))) {
                    continue;
                }

                if (
                    socket.user &&
                    socket.user.permissions &&
                    socket.user.permissions.canModerateChat
                ) {
                    socket.send('removemessage', messageId, user.username);
                } else {
                    socket.send('removemessage', messageId);
                }
            }
        });

        setInterval(() => this.clearStalePendingGames(), 60 * 1000);
        setInterval(() => this.purgeOldReports(), DayMs);
    }

    async init() {
        await this.deckService.init();
        this.restrictedListData = await this.cardService.getRestrictedList();
        await this.eventService.init();
        this.deckService.on('cardDataReloaded', () => this.sendCardData('allnodes'));
        for (const nodeName of this.nodesWaitingForCardData) {
            this.sendCardData(nodeName);
        }
        this.nodesWaitingForCardData.clear();
        // A lobby restarted more often than daily would otherwise never purge
        this.purgeOldReports();
    }

    // External methods
    getStatus() {
        return this.router.getNodeStatus();
    }

    disableNode(nodeName) {
        return this.router.disableNode(nodeName);
    }

    enableNode(nodeName) {
        return this.router.enableNode(nodeName);
    }

    debugDump() {
        let games = Object.values(this.games).map((game) => {
            let players = Object.values(game.players).map((player) => {
                return {
                    name: player.name,
                    left: player.left,
                    disconnected: player.disconnected,
                    id: player.id
                };
            });

            let spectators = Object.values(game.spectators).map((spectator) => {
                return {
                    name: spectator.name,
                    id: spectator.id
                };
            });

            return {
                name: game.name,
                players: players,
                spectators: spectators,
                id: game.id,
                started: game.started,
                node: game.node ? game.node.identity : 'None',
                startedAt: game.createdAt
            };
        });

        let nodes = this.router.getNodeStatus();

        return {
            games: games,
            nodes: nodes,
            socketCount: Object.values(this.sockets).length,
            userCount: Object.values(this.users).length
        };
    }

    // Helpers
    findGameForUser(user) {
        return Object.values(this.games).find((game) => {
            if (game.spectators[user]) {
                return true;
            }

            let player = game.players[user];

            if (!player || player.left) {
                return false;
            }

            return true;
        });
    }

    getUserList() {
        let userList = Object.values(this.users).map((user) => {
            return user.getShortSummary();
        });

        userList = sortBy(userList, (user) => {
            return user.name.toLowerCase();
        });

        return userList;
    }

    isUserRestricted(user) {
        if (!user || user.trustState !== 'restricted') {
            return false;
        }

        if (!user.restrictedUntil) {
            return true;
        }

        return new Date(user.restrictedUntil).getTime() > Date.now();
    }

    handshake(ioSocket, next) {
        if (ioSocket.handshake.auth.token && ioSocket.handshake.auth.token !== 'undefined') {
            jwt.verify(
                ioSocket.handshake.auth.token,
                this.configService.getValue('secret'),
                (err, user) => {
                    if (err) {
                        ioSocket.emit('authfailed');
                        return;
                    }

                    this.userService
                        .getUserById(user._id)
                        .then((dbUser) => {
                            if (!dbUser) {
                                ioSocket.emit('authfailed');
                                return;
                            }

                            let socket = this.sockets[ioSocket.id];
                            if (!socket) {
                                logger.error(
                                    'Tried to authenticate socket but could not find it %s',
                                    dbUser.username
                                );
                                return;
                            }

                            if (dbUser.disabled) {
                                ioSocket.disconnect();
                                return;
                            }

                            ioSocket.request.user = dbUser.getWireSafeDetails();
                            socket.user = dbUser;
                            this.users[dbUser.username] = socket.user;

                            this.doPostAuth(socket);
                        })
                        .catch((err) => {
                            logger.error(err);
                        });
                }
            );
        }

        if ((process.env.VERSION || 'Local build') !== ioSocket.handshake.query.version) {
            ioSocket.emit(
                'banner',
                'Your client version is out of date, please refresh or clear your cache to get the latest version'
            );
        }

        next();
    }

    // Actions
    mapGamesToGameSummaries(games) {
        return _.chain(games)
            .map((game) => game.getSummary())
            .value();
    }

    sendUserListFilteredWithBlockList(socket, userList) {
        let filteredUsers = userList;

        if (socket.user) {
            filteredUsers = userList.filter((user) => {
                return !socket.user.hasUserBlocked(user);
            });
        }

        socket.send('users', filteredUsers);
    }

    broadcastUserMessage(user, message) {
        for (let socket of Object.values(this.sockets)) {
            if (socket.user === user || (socket.user && socket.user.hasUserBlocked(user))) {
                continue;
            }

            socket.send(message, user.getShortSummary());
        }
    }

    broadcastGameMessage(message, games) {
        if (!Array.isArray(games)) {
            games = [games];
        }

        for (let socket of Object.values(this.sockets)) {
            if (!socket) {
                continue;
            }

            let filteredGames = Object.values(games).filter((game) =>
                game.isVisibleFor(socket.user)
            );
            let gameSummaries = filteredGames.map((game) => game.getSummary());

            if (gameSummaries.length > 0) {
                socket.send(message, gameSummaries);
            }
        }
    }

    broadcastGameList(socket) {
        let sockets = {};

        if (socket) {
            sockets[socket.id] = socket;
        } else {
            sockets = this.sockets;
        }

        for (let socket of Object.values(sockets)) {
            let filteredGames = Object.values(this.games).filter((game) =>
                game.isVisibleFor(socket.user)
            );
            let gameSummaries = this.mapGamesToGameSummaries(filteredGames);
            socket.send('games', gameSummaries);
        }
    }

    broadcastUserList() {
        let users = this.getUserList();

        for (let socket of Object.values(this.sockets)) {
            this.sendUserListFilteredWithBlockList(socket, users);
        }
    }

    sendGameState(game) {
        if (game.started) {
            return;
        }

        for (let player of Object.values(game.getPlayersAndSpectators())) {
            if (!this.sockets[player.id]) {
                logger.info('Wanted to send to %s but have no socket', player.id);
                continue;
            }

            this.sockets[player.id].send('gamestate', game.getSummary(player.name));
        }
    }

    clearGamesForNode(nodeName) {
        for (let game of Object.values(this.games)) {
            if (game.node && game.node.identity === nodeName) {
                delete this.games[game.id];
            }
        }

        this.broadcastGameList();
    }

    clearStalePendingGames() {
        // 15 minutes per player beyond the first (eg. 4 players = 45 minutes)
        const timeoutFunc = (game) => Math.max(1, game.maxPlayers - 1) * 15 * 60 * 1000;

        const staleGames = Object.values(this.games).filter(
            (game) => !game.started && Date.now() - game.createdAt > timeoutFunc(game)
        );

        for (const game of staleGames) {
            logger.info('closed pending game %s due to inactivity', game.id);
            delete this.games[game.id];
        }

        if (staleGames.length > 0) {
            this.broadcastGameMessage('removegame', staleGames);
        }
    }

    sendFilteredMessages(socket) {
        this.messageService
            .getLastMessages(socket.user?.permissions?.canModerateChat)
            .then((messages) => {
                let messagesToSend = this.filterMessages(messages, socket);
                socket.send('lobbymessages', messagesToSend.reverse());
            });
    }

    filterMessages(messages, socket) {
        if (!socket.user) {
            return messages;
        }

        return messages.filter((message) => {
            return !socket.user.hasUserBlocked(message.user);
        });
    }

    // Events
    onConnection(ioSocket) {
        ioSocket.on('ping', (cb) => {
            if (typeof cb === 'function') cb();
        });

        let socket = new Socket(ioSocket, { configService: this.configService });

        socket.registerEvent('lobbychat', this.onLobbyChat.bind(this));
        socket.registerEvent('newgame', this.onNewGame.bind(this));
        socket.registerEvent('joingame', this.onJoinGame.bind(this));
        socket.registerEvent('leavegame', this.onLeaveGame.bind(this));
        socket.registerEvent('watchgame', this.onWatchGame.bind(this));
        socket.registerEvent('startgame', this.onStartGame.bind(this));
        socket.registerEvent('chat', this.onPendingGameChat.bind(this));
        socket.registerEvent('selectdeck', this.onSelectDeck.bind(this));
        socket.registerEvent('connectfailed', this.onConnectFailed.bind(this));
        socket.registerEvent('removegame', this.onRemoveGame.bind(this));
        socket.registerEvent('clearsessions', this.onClearSessions.bind(this));
        socket.registerEvent('getnodestatus', this.onGetNodeStatus.bind(this));
        socket.registerEvent('togglenode', this.onToggleNode.bind(this));
        socket.registerEvent('restartnode', this.onRestartNode.bind(this));
        socket.registerEvent('motd', this.onMotdChange.bind(this));
        socket.registerEvent('report', this.onReport.bind(this));

        socket.on('authenticate', this.onAuthenticated.bind(this));
        socket.on('disconnect', this.onSocketDisconnected.bind(this));

        this.sockets[ioSocket.id] = socket;

        if (socket.user) {
            this.users[socket.user.username] = socket.user;

            this.broadcastUserMessage(socket.user, 'newuser');
        }

        this.sendUserListFilteredWithBlockList(socket, this.getUserList());
        this.sendFilteredMessages(socket);
        this.broadcastGameList(socket);

        this.messageService
            .getMotdMessage()
            .then((message) => {
                if (message) {
                    socket.send('motd', message[0]);
                }
            })
            .catch((err) => {
                logger.error(err);
            });

        if (!socket.user) {
            return;
        }

        let game = this.findGameForUser(socket.user.username);
        if (game && game.started) {
            this.sendHandoff(socket, game.node, game.id);
        }
    }

    doPostAuth(socket) {
        let user = socket.user;

        if (!user) {
            return;
        }

        this.broadcastUserMessage(user, 'newuser');
        this.sendFilteredMessages(socket);
        this.sendUserListFilteredWithBlockList(socket, this.getUserList());
        this.broadcastGameList(socket);
        this.sendReportCount(socket);

        let game = this.findGameForUser(user.username);
        if (game && game.started) {
            this.sendHandoff(socket, game.node, game.id);
        }
    }

    onAuthenticated(socket, user) {
        if (socket.user) {
            return;
        }

        this.userService
            .getUserById(user._id)
            .then((dbUser) => {
                if (!dbUser || dbUser.disabled) {
                    socket.disconnect();
                    return;
                }

                this.users[dbUser.username] = dbUser;
                socket.user = dbUser;

                this.doPostAuth(socket);
            })
            .catch((err) => {
                logger.error(err);
            });
    }

    onSocketDisconnected(socket, reason) {
        if (!socket) {
            return;
        }

        delete this.sockets[socket.id];

        if (!socket.user) {
            return;
        }

        this.broadcastUserMessage(socket.user, 'userleft');

        delete this.users[socket.user.username];

        logger.info("user '%s' disconnected from the lobby: %s", socket.user.username, reason);

        let game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        game.disconnect(socket.user.username);

        if (game.isEmpty()) {
            this.broadcastGameMessage('removegame', game);
            delete this.games[game.id];
        } else {
            this.broadcastGameMessage('updategame', game);
            this.sendGameState(game);
        }
    }

    async onNewGame(socket, gameDetails) {
        if (this.isUserRestricted(socket.user)) {
            socket.send(
                'gameerror',
                'This account is temporarily restricted and cannot create new games.'
            );
            return;
        }

        if (!gameDetails || typeof gameDetails !== 'object') {
            return;
        }

        let existingGame = this.findGameForUser(socket.user.username);
        if (existingGame) {
            return;
        }

        if (gameDetails.quickJoin) {
            let sortedGames = sortBy(Object.values(this.games), (game) => game.createdAt);
            let gameToJoin = sortedGames.find(
                (game) =>
                    !game.started &&
                    game.gameType === gameDetails.gameType &&
                    Object.values(game.players).length < 2 &&
                    !game.password &&
                    !game.gamePrivate
            );

            if (gameToJoin) {
                let message = await gameToJoin.join(
                    socket.id,
                    socket.user,
                    undefined,
                    this.deckService
                );
                if (message) {
                    socket.send('passworderror', message);

                    return;
                }

                socket.joinChannel(gameToJoin.id);

                this.sendGameState(gameToJoin);
                this.broadcastGameMessage('updategame', gameToJoin);

                return;
            }
        }

        const restrictedListsResult = this.cardService.getRestrictedList();
        const eventResult =
            !gameDetails.eventId || gameDetails.eventId === 'none'
                ? Promise.resolve({ _id: 'none' })
                : this.eventService.getEventById(String(gameDetails.eventId));

        return Promise.all([eventResult, restrictedListsResult]).then(
            async ([event, restrictedLists]) => {
                if (!event) {
                    socket.send('gameerror', 'The selected event could not be found.');
                    return;
                }

                if (
                    Array.isArray(event.validTableCreators) &&
                    !event.validTableCreators.some(
                        (name) =>
                            typeof name === 'string' &&
                            name.toLowerCase() === socket.user.username.toLowerCase()
                    )
                ) {
                    socket.send(
                        'gameerror',
                        'You are not permitted to create games for this event.'
                    );
                    return;
                }

                // The event and restricted list must come from the server, never from the client
                const { event: _event, restrictedList: _restrictedList, ...details } = gameDetails;

                if (event._id !== 'none') {
                    details.gameFormat = event.format;
                    details.gameVariant = event.variant;
                    details.gameLegality = event.legality;
                    details.gameType = event.gameType;

                    if (event.useEventGameOptions && event.eventGameOptions) {
                        const { spectators, gamePrivate, ...options } = event.eventGameOptions;
                        Object.assign(details, options);
                        // Events store these as false by default, so only true is treated as a
                        // decision; false leaves it to the game's creator
                        if (spectators === true) {
                            details.allowSpectators = true;
                        }
                        if (gamePrivate === true) {
                            details.gamePrivate = true;
                        }
                    }

                    if (Array.isArray(event.validSpectators)) {
                        details.allowSpectators = true;
                    }
                }

                let restrictedList;
                if (details.gameLegality === 'custom') {
                    restrictedList = event.customLegality;
                } else if (details.gameLegality === 'latest') {
                    restrictedList = restrictedLists.find(
                        (rl) =>
                            rl.format === details.gameFormat &&
                            rl.variant === details.gameVariant &&
                            rl.active
                    );
                } else {
                    restrictedList = restrictedLists.find((l) => l._id === details.gameLegality);
                }

                let game = new PendingGame(socket.user, this.instance, {
                    ...details,
                    event,
                    restrictedList
                });
                await game.newGame(
                    socket.id,
                    socket.user,
                    details.password,
                    true,
                    this.deckService
                );
                await this.attachLockedDeckAltArts(game, socket.user);

                socket.joinChannel(game.id);
                this.sendGameState(game);

                this.games[game.id] = game;
                this.broadcastGameMessage('newgame', game);
            }
        );
    }

    async onJoinGame(socket, gameId, password) {
        if (this.isUserRestricted(socket.user)) {
            socket.send(
                'gameerror',
                'This account is temporarily restricted and cannot join games.'
            );
            return;
        }

        let existingGame = this.findGameForUser(socket.user.username);
        if (existingGame) {
            return;
        }

        let game = this.games[gameId];
        if (!game) {
            return;
        }

        let message = await game.join(socket.id, socket.user, password, this.deckService);
        if (message) {
            socket.send('passworderror', message);
            return;
        }

        await this.attachLockedDeckAltArts(game, socket.user);

        socket.joinChannel(game.id);

        this.sendGameState(game);
        this.broadcastGameMessage('updategame', game);
    }

    async onStartGame(socket) {
        let game = this.findGameForUser(socket.user.username);

        if (!game || game.started) {
            return;
        }

        if (
            Object.values(game.getPlayers()).some((player) => {
                return !player.deck;
            })
        ) {
            return;
        }

        if (!game.isOwner(socket.user.username)) {
            return;
        }

        let gameNode = this.router.startGame(game);
        if (!gameNode) {
            socket.send('gameerror', 'No game nodes available. Try again later.');
            return;
        }

        game.node = gameNode;
        game.started = true;

        this.broadcastGameMessage('updategame', game);

        for (let player of Object.values(game.getPlayersAndSpectators())) {
            let socket = this.sockets[player.id];

            if (
                game.event?.lockDecks &&
                player.deck &&
                !player.deck.eventId &&
                player.deck.username === player.name
            ) {
                await this.deckService.useDeckForEvent(
                    player.deck._id.toString(),
                    game.event._id.toString()
                );
            }
            if (!socket || !socket.user) {
                logger.error(`Wanted to handoff to ${player.name}, but couldn't find a socket`);
                continue;
            }

            this.sendHandoff(socket, gameNode, game.id);
        }
    }

    sendHandoff(socket, gameNode, gameId) {
        let authToken = jwt.sign(
            socket.user.getWireSafeDetails(),
            this.configService.getValue('secret'),
            { expiresIn: '5m' }
        );

        const handoffData = {
            port: gameNode.port,
            protocol: gameNode.protocol,
            name: gameNode.identity,
            authToken: authToken,
            gameId: gameId
        };

        // Only include address if it's defined
        if (gameNode.address) {
            handoffData.address = gameNode.address;
        }

        socket.send('handoff', handoffData);
    }

    onWatchGame(socket, gameId, password) {
        let existingGame = this.findGameForUser(socket.user.username);
        if (existingGame) {
            return;
        }

        let game = this.games[gameId];
        if (!game) {
            return;
        }

        let message = game.watch(socket.id, socket.user, password);
        if (message) {
            socket.send('passworderror', message);

            return;
        }

        socket.joinChannel(game.id);

        if (game.started) {
            this.router.addSpectator(game, socket.user.getGameNodeDetails());
            this.sendHandoff(socket, game.node, game.id);
        } else {
            this.sendGameState(game);
        }
    }

    onLeaveGame(socket) {
        let game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        socket.send('cleargamestate');
        socket.leaveChannel(game.id);
        this.removeFromPendingGame(game, socket.user.username);
    }

    removeFromPendingGame(game, username) {
        game.leave(username);

        if (game.isEmpty()) {
            this.broadcastGameMessage('removegame', game);
            delete this.games[game.id];
        } else {
            this.broadcastGameMessage('updategame', game);
            this.sendGameState(game);
        }
    }

    onPendingGameChat(socket, message) {
        if (typeof message !== 'string') {
            return;
        }

        message = message.substring(0, MaxChatMessageLength);

        let game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        if (socket.user.chatBanned) {
            socket.send('chatbanned');
            return;
        }

        game.chat(socket.user.username, message);
        this.sendGameState(game);
    }

    async onLobbyChat(socket, message) {
        if (typeof message !== 'string') {
            return;
        }

        message = message.trim().substring(0, MaxChatMessageLength);
        if (!message) {
            return;
        }

        if (socket.user.chatBanned) {
            socket.send('chatbanned');
            return;
        }

        if (this.isUserRestricted(socket.user)) {
            socket.send('nochat');
            return;
        }

        if (
            Date.now() - socket.user.registered <
            this.configService.getValue('minLobbyChatTime') * 1000
        ) {
            socket.send('nochat');
            return;
        }

        let chatMessage = {
            user: socket.user.getShortSummary(),
            message: message,
            time: new Date()
        };
        let newMessage = await this.messageService.addMessage(chatMessage);
        for (let s of Object.values(this.sockets)) {
            if (s.user && s.user.hasUserBlocked(socket.user)) {
                continue;
            }

            s.send('lobbychat', newMessage);
        }
    }

    async onSelectDeck(socket, deckId) {
        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        if (!deckId || (typeof deckId !== 'string' && typeof deckId !== 'object')) {
            return;
        }

        const deck = await this.deckService.getById(deckId.toString(), {
            format: game.gameFormat,
            variant: game.gameVariant,
            legality: game.restrictedList,
            eventId: game.event?._id
        });

        // Players may only use their own decks, or the shared standalone decks
        if (!deck || (deck.username !== socket.user.username && !deck.standaloneDeckId)) {
            return;
        }

        await this.attachAltArts(deck, socket.user);
        game.selectDeck(socket.user.username, deck);

        this.sendGameState(game);
    }

    async attachAltArts(deck, user) {
        const codes = [...new Set([...deckCardCodes(deck), deck.faction?.value].filter(Boolean))];

        try {
            deck.altArts = await this.altArtService.getArtsInUse(user._id, codes);
        } catch (err) {
            logger.error('Error loading alt arts for %s %s', user.username, err);
            deck.altArts = {};
        }
    }

    async attachLockedDeckAltArts(game, user) {
        const deck = game.players?.[user.username]?.deck;
        if (deck && !deck.altArts) {
            await this.attachAltArts(deck, user);
        }
    }

    onConnectFailed(socket) {
        let game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        logger.info("user '%s' failed to handoff to game server", socket.user.username);
        this.router.notifyFailedConnect(game, socket.user.username);
    }

    onRemoveGame(socket, gameId) {
        if (!socket.user.permissions.canManageGames) {
            return;
        }

        let game = this.games[gameId];
        if (!game) {
            return;
        }

        logger.info(socket.user.username, 'closed game %s (%s) forcefully', game.id, game.name);

        if (!game.started) {
            delete this.games[game.id];
            this.broadcastGameMessage('removegame', game);
        } else {
            this.router.closeGame(game);
        }
    }

    onGetNodeStatus(socket) {
        if (!socket.user.permissions.canManageNodes) {
            return;
        }

        socket.send('nodestatus', this.router.getNodeStatus());
    }

    onToggleNode(socket, node) {
        if (!socket.user.permissions.canManageNodes) {
            return;
        }

        this.router.toggleNode(node);

        socket.send('nodestatus', this.router.getNodeStatus());
    }

    onRestartNode(socket, node) {
        if (!socket.user.permissions.canManageNodes) {
            return;
        }

        this.router.restartNode(node);

        socket.send('nodestatus', this.router.getNodeStatus());
    }

    onMotdChange(socket, motd) {
        if (!socket.user.permissions.canManageMotd) {
            return;
        }

        let newMotd =
            motd && typeof motd.message === 'string' && motd.message
                ? {
                      message: motd.message,
                      motdType: motd.motdType,
                      type: 'motd',
                      user: socket.user.getShortSummary(),
                      time: new Date()
                  }
                : {};

        this.messageService
            .setMotdMessage(newMotd)
            .then(() => {
                this.io.emit('motd', { message: newMotd.message, motdType: newMotd.motdType });
            })
            .catch((err) => {
                logger.error(err);
            });
    }

    // router Events
    onGameClosed(gameId) {
        let game = this.games[gameId];

        if (!game) {
            return;
        }

        delete this.games[gameId];
        this.broadcastGameMessage('removegame', game);
    }

    async onGameRematch(oldGame) {
        let gameId = oldGame.gameId;
        let game = this.games[gameId];

        if (!game) {
            return;
        }

        delete this.games[gameId];
        this.broadcastGameMessage('removegame', game);

        let newGame = new PendingGame(game.owner, game.instance, {
            name: game.name,
            event: game.event,
            restrictedList: game.restrictedList,
            allowSpectators: game.allowSpectators,
            showHand: game.showHand,
            gamePrivate: game.gamePrivate,
            gameFormat: game.gameFormat,
            gameVariant: game.gameVariant,
            gameType: game.gameType,
            useGameTimeLimit: game.useGameTimeLimit,
            gameTimeLimit: game.gameTimeLimit,
            muteSpectators: game.muteSpectators,
            useChessClocks: game.useChessClocks,
            chessClockTimeLimit: game.chessClockTimeLimit,
            chessClockDelay: game.chessClockDelay,
            maxPlayers: game.maxPlayers,
            randomSeats: game.randomSeats,
            allowMultipleWinners: game.allowMultipleWinners
        });
        newGame.rematch = true;

        let owner = game.getPlayerOrSpectator(game.owner.username);
        if (!owner) {
            logger.error("Tried to rematch but the owner wasn't in the game");
            return;
        }

        let socket = this.sockets[owner.id];
        if (!socket) {
            logger.error("Tried to rematch but the owner's socket has gone away");
            return;
        }

        this.games[newGame.id] = newGame;
        await newGame.newGame(socket.id, socket.user, null, true);

        socket.joinChannel(newGame.id);
        this.sendGameState(newGame);

        let promises = [this.onSelectDeck(socket, owner.deck._id)];

        for (let player of Object.values(game.getPlayers()).filter(
            (player) => player.name !== newGame.owner.username
        )) {
            let socket = this.sockets[player.id];

            if (!socket) {
                logger.warn(
                    `Tried to add ${player.name} to a rematch but couldn't find their socket`
                );
                continue;
            }

            await newGame.join(socket.id, player.user, undefined, this.deckService);
            promises.push(this.onSelectDeck(socket, player.deck._id));
        }

        for (let spectator of game.getSpectators()) {
            let socket = this.sockets[spectator.id];

            if (!socket) {
                logger.warn(
                    `Tried to add ${spectator.name} to spectate a rematch but couldn't find their socket`
                );
                continue;
            }

            newGame.watch(socket.id, spectator.user);
        }

        // Set the password after everyone has joined, so we don't need to worry about overriding the password, or storing it unencrypted/hashed
        newGame.password = game.password;

        Promise.all(promises).then(() => {
            this.onStartGame(socket, newGame.id);
        });

        this.broadcastGameMessage('newgame', newGame);
    }

    onPlayerLeft(gameId, player) {
        let game = this.games[gameId];

        if (!game) {
            return;
        }

        game.leave(player);

        if (game.isEmpty()) {
            this.broadcastGameMessage('removegame', game);
            delete this.games[gameId];
        } else {
            this.broadcastGameMessage('updategame', game);
        }
    }

    onClearSessions(socket, username) {
        if (!socket.user.permissions.canManageUsers || typeof username !== 'string') {
            return;
        }

        logger.info('%s cleared sessions for %s', socket.user.username, username);

        return this.userService.clearUserSessions(username).then((success) => {
            if (!success) {
                logger.error(`Failed to clear sessions for user ${username}`, username);
                return;
            }

            let game = this.findGameForUser(username);

            if (game) {
                logger.info(
                    'closed game %s (%s) forcefully due to clear session on %s',
                    game.id,
                    game.name,
                    username
                );

                if (!game.started) {
                    delete this.games[game.id];
                } else {
                    this.router.closeGame(game);
                }
            }

            let socket = Object.values(this.sockets).find((socket) => {
                return socket.user && socket.user.username === username;
            });

            if (socket) {
                socket.disconnect();
            }
        });
    }

    onAltArtsSent(usernames) {
        const recipients = new Set(usernames);

        for (let socket of Object.values(this.sockets)) {
            if (socket.user && recipients.has(socket.user.username)) {
                socket.send('altartspending');
            }
        }
    }

    // The update goes at the end of the second, so the last change is always reported
    notifyAltArtAdmins(key, ...message) {
        if (this.altArtAdminUpdates.has(key)) {
            return;
        }

        this.altArtAdminUpdates.set(
            key,
            setTimeout(() => {
                this.altArtAdminUpdates.delete(key);
                for (let socket of Object.values(this.sockets)) {
                    if (socket.user?.permissions?.canManageAltArts) {
                        socket.send(...message);
                    }
                }
            }, AltArtAdminUpdateMs)
        );
    }

    async onReport(socket, request, ack) {
        const reply = typeof ack === 'function' ? ack : () => {};
        if (!socket.user) {
            return;
        }

        const { report, error } = parseReport(request);
        if (error) {
            reply({ success: false, message: error });
            return;
        }

        const username = socket.user.username;
        const game = this.findGameForUser(username);
        let target;
        if (request.source === 'lobby' && /^\d{1,18}$/.test(String(request.messageId))) {
            let snapshot;
            try {
                snapshot = await this.messageService.getReportSnapshot(
                    Number(request.messageId),
                    username
                );
            } catch (err) {
                logger.error('Failed to look up a reported lobby message', err);
                reply(reportResult({ error: 'failed' }));
                return;
            }
            target = snapshot && {
                source: 'lobby',
                reference: String(request.messageId),
                reportedUsername: snapshot.from,
                reportedUserId: snapshot.fromId,
                snapshot: { messages: snapshot.messages }
            };
        } else if (request.source === 'pendinggame' && game && !game.started) {
            target = chatReportTarget('pendinggame', game, request.messageId, username);
        } else if (request.source === 'user') {
            target = userReportTarget(request.username, game);
        }

        reply(await this.fileReport({ username, id: socket.user._id }, target, report));
    }

    async onGameReport(identity, { requestId, reporter, reporterId, target, report }) {
        const result = await this.fileReport(
            { username: reporter, id: reporterId },
            target,
            parseReport(report).report
        );

        this.router.sendReportResult(identity, requestId, result);
    }

    async fileReport(reporter, target, report) {
        if (!target || !report) {
            return reportResult({ error: 'notfound' });
        }

        try {
            return reportResult(
                await this.reportService.createReport({
                    reporter: reporter.username,
                    reporterId: reporter.id,
                    ...target,
                    ...report
                })
            );
        } catch (err) {
            logger.error('Failed to save report', err);

            return reportResult({ error: 'failed' });
        }
    }

    async sendReportCount(socket) {
        if (!socket.user?.permissions?.canModerateChat) {
            return;
        }

        try {
            socket.send('reportcount', await this.reportService.countOpen());
        } catch (err) {
            logger.error('Failed to count open reports', err);
        }
    }

    async broadcastReportCount() {
        const moderators = Object.values(this.sockets).filter(
            (socket) => socket.user?.permissions?.canModerateChat
        );
        if (moderators.length === 0) {
            return;
        }

        try {
            const count = await this.reportService.countOpen();
            for (const socket of moderators) {
                socket.send('reportcount', count);
            }
        } catch (err) {
            logger.error('Failed to count open reports', err);
        }
    }

    async purgeOldReports() {
        try {
            const purged = await this.reportService.purgeOldReports();
            if (purged > 0) {
                logger.info(`Deleted ${purged} reports past their retention period`);
            }
        } catch (err) {
            logger.error('Failed to delete old reports', err);
        }
    }

    // The lobby can hold more than one copy of a user, as each socket and game keeps the one it was given
    onChatBanChanged({ username, chatBanned }) {
        const copies = new Set();
        if (this.users[username]) {
            copies.add(this.users[username]);
        }

        for (const socket of Object.values(this.sockets)) {
            if (socket.user?.username === username) {
                copies.add(socket.user);
            }
        }

        for (const game of Object.values(this.games)) {
            const player = game.getPlayerOrSpectator(username);
            if (player?.user) {
                copies.add(player.user);
            }
        }

        for (const user of copies) {
            user.chatBanned = chatBanned;
        }

        this.router.setChatBanned(username, chatBanned);
    }

    onUserRenamed({ oldUsername, newUsername }) {
        const oldEntry = oldUsername.toLowerCase();
        const newEntry = newUsername.toLowerCase();
        const users = new Set([
            ...Object.values(this.users),
            ...Object.values(this.sockets).map((socket) => socket.user)
        ]);
        const blockers = new Set();
        for (const user of users) {
            if (user?.blockList.includes(oldEntry)) {
                user.blockList = [
                    ...new Set(
                        user.blockList.map((entry) => (entry === oldEntry ? newEntry : entry))
                    )
                ];
                blockers.add(user.username);
            }
        }
        for (const socket of Object.values(this.sockets)) {
            if (blockers.has(socket.user?.username)) {
                socket.send('blockedplayerrenamed', { from: oldEntry, to: newEntry });
            }
        }

        logger.info('%s was renamed to %s by a moderator', oldUsername, newUsername);

        const game = this.findGameForUser(oldUsername);
        if (game && !game.started) {
            this.removeFromPendingGame(game, oldUsername);
        } else if (game?.spectators[oldUsername]) {
            this.router.removeSpectator(game, oldUsername);
        } else if (game) {
            this.router.closeGame(game);
        }

        for (const socket of Object.values(this.sockets)) {
            if (socket.user?.username === oldUsername) {
                socket.send('renamed', newUsername);
                socket.disconnect();
            }
        }
    }

    async syncChatBans(nodeName, games) {
        const people = games.flatMap((game) => [
            ...Object.values(game.players),
            ...Object.values(game.spectators)
        ]);
        const ids = [...new Set(people.map((person) => person.user?._id).filter(Boolean))];
        if (ids.length === 0) {
            return;
        }

        let bans;
        try {
            bans = await this.userService.getChatBans(ids);
        } catch (err) {
            logger.error('Failed to look up chat bans for a reconnected node', err);
            return;
        }

        for (const person of people) {
            const banned = bans.get(String(person.user?._id));
            if (banned !== undefined && banned !== !!person.user.chatBanned) {
                this.router.setChatBanned(person.name, banned, nodeName);
            }
        }
    }

    onBlocklistChanged(user) {
        let updatedUser = this.users[user.username];

        if (!updatedUser) {
            return;
        }

        updatedUser.blockList = user.blockList;
    }

    onWorkerTimedOut(nodeName) {
        this.clearGamesForNode(nodeName);
    }

    // The router registers the node once this returns, so the card data must be sent synchronously
    // to reach the node before any game it is sent.
    onWorkerStarted(nodeName) {
        if (!this.deckService.hasCardData() || !this.restrictedListData) {
            this.nodesWaitingForCardData.add(nodeName);
            return;
        }

        this.sendCardData(nodeName);
    }

    sendCardData(channel) {
        const cards = this.deckService.cards;
        this.router.sendCommand(channel, 'CARDDATA', {
            titleCardData: Object.fromEntries(
                Object.entries(cards).filter(([, card]) => card.type === 'title')
            ),
            cardData: cards,
            packData: this.deckService.packs,
            restrictedListData: this.restrictedListData
        });
    }

    onNodeReconnected(nodeName, games) {
        for (let game of Object.values(games)) {
            let owner = game.players[game.owner];

            if (!owner) {
                logger.error("Got a game where the owner wasn't a player: %s", game.owner);
                continue;
            }

            let syncGame = new PendingGame(new User(owner.user), game.instance, game);
            syncGame.id = game.id;
            syncGame.node = this.router.workers[nodeName];
            syncGame.createdAt = game.startedAt;
            syncGame.started = game.started;
            syncGame.password = game.password;

            for (let player of Object.values(game.players)) {
                syncGame.players[player.name] = {
                    id: player.id,
                    name: player.name,
                    owner: game.owner === player.name,
                    seatNo: player.seatNo,
                    faction: { cardData: { code: player.faction } },
                    agendas: player.agendas?.map((code) => ({ cardData: { code } })),
                    user: new User(player.user)
                };
            }

            for (let player of Object.values(game.spectators)) {
                syncGame.spectators[player.name] = {
                    id: player.id,
                    name: player.name,
                    user: new User(player.user)
                };
            }

            this.games[syncGame.id] = syncGame;
        }

        for (let game of Object.values(this.games)) {
            if (
                game.node &&
                game.node.identity === nodeName &&
                Object.values(games).find((nodeGame) => {
                    return nodeGame.id === game.id;
                })
            ) {
                this.games[game.id] = game;
            } else if (game.node && game.node.identity === nodeName) {
                delete this.games[game.id];
            }
        }

        this.broadcastGameList();
    }
}

export default Lobby;
