import _ from 'underscore';
import { randomUUID } from 'node:crypto';
import { Server as socketio } from 'socket.io';
import jwt from 'jsonwebtoken';
import * as Sentry from '@sentry/node';
import http from 'http';
import https from 'https';
import fs from 'fs';
import config from 'config';
import { detectBinary } from '../util.js';
import logger from '../log.js';
import GameSocket from './gamesocket.js';
import Game from '../game/game.js';
import GameCommands from '../game/GameCommands.js';
import Socket from '../socket.js';
import ConfigService from '../services/ConfigService.js';
import TextHelper from '../game/TextHelper.js';
import HealthServer from './healthserver.js';
import { checkSecrets } from '../configCheck.js';
import { appendDelta, diffGameState, snapshotGameState } from '../../shared/gameStateDiff.js';
import { sentryDataCollection } from '../../shared/sentryDataCollection.js';
import { UnauthorizedError } from '../../shared/socketErrors.js';
import { ReportErrors, chatReportTarget, parseReport, userReportTarget } from '../reports.js';

const ReportReplyTimeout = 15 * 1000;

if (config.sentryDsn) {
    Sentry.init({
        dsn: config.sentryDsn,
        release: process.env.VERSION || 'Local build',
        dataCollection: sentryDataCollection
    });
}

function describePlayers(game) {
    return game
        .getAllPlayers()
        .map((player) => {
            const states = [];
            if (player.eliminated) {
                states.push(`eliminated (${player.eliminatedReason})`);
            }
            if (player.left) {
                states.push('left');
            }
            const disconnectedFor = game.disconnectHandler.disconnectedFor(player);
            if (disconnectedFor > 0) {
                states.push(`disconnected for ${Math.round(disconnectedFor / 1000)}s`);
            }
            const waitedFor = game.inactivityHandler.waitedFor(player);
            if (waitedFor > 0) {
                states.push(`waited on alone for ${Math.round(waitedFor / 1000)}s`);
            }

            return `${player.name} ${states.length > 0 ? states.join(', ') : 'playing'}`;
        })
        .join('; ');
}

class GameServer {
    constructor() {
        this.configService = new ConfigService();
        checkSecrets(this.configService, ['secret']);
        this.games = {};
        this.pendingProblemReports = new WeakMap();
        this.sentStates = new WeakMap();
        this.handledMessages = new WeakMap();
        this.pendingReports = new Map();

        this.protocol = 'https';

        try {
            var privateKey = fs.readFileSync(config.keyPath).toString();
            var certificate = fs.readFileSync(config.certPath).toString();
        } catch (e) {
            this.protocol = 'http';
        }

        this.host = process.env.HOST || config.host || undefined;

        this.gameSocket = new GameSocket(
            this.configService,
            this.host,
            this.protocol,
            process.env.VERSION || 'Local build'
        );
        this.gameSocket.on('onStartGame', this.onStartGame.bind(this));
        this.gameSocket.on('onSpectator', this.onSpectator.bind(this));
        this.gameSocket.on('onGameSync', this.onGameSync.bind(this));
        this.gameSocket.on('onFailedConnect', this.onFailedConnect.bind(this));
        this.gameSocket.on('onCloseGame', this.onCloseGame.bind(this));
        this.gameSocket.on('onCardData', this.onCardData.bind(this));
        this.gameSocket.on('onProblemReportSaved', this.onProblemReportSaved.bind(this));
        this.gameSocket.on('onProblemReportFailed', this.onProblemReportFailed.bind(this));
        this.gameSocket.on('onChatBan', this.onChatBan.bind(this));
        this.gameSocket.on('onRemoveSpectator', this.onRemoveSpectator.bind(this));
        this.gameSocket.on('onReportResult', this.onReportResult.bind(this));

        var server = undefined;

        if (!privateKey || !certificate) {
            server = http.createServer();
        } else {
            server = https.createServer({ key: privateKey, cert: certificate });
        }

        const that = this;
        server.listen(process.env.PORT || config.socketioPort, function onStart(err) {
            if (err) {
                logger.error(err);
            }

            logger.info(
                `==> Listening on ${that.protocol}://${that.host || 'localhost'}:${process.env.PORT || config.socketioPort}/.`
            );
        });

        // Heartbeats every 10s find a dead connection within 30s, while a client may miss them for 20s on
        // a lossy link before it is dropped
        var options = {
            perMessageDeflate: false,
            pingInterval: 10000,
            pingTimeout: 20000
        };

        // Always set path based on node identity for routing
        const nodeIdentity = process.env.SERVER || config.nodeIdentity;
        if (nodeIdentity) {
            options.path = '/' + nodeIdentity + '/socket.io';
        }

        const corsOrigin = config.origin;
        if (corsOrigin) {
            options.cors = { origin: corsOrigin };
        }

        this.io = new socketio(server, options);
        this.io.use(this.handshake.bind(this));

        this.io.on('connection', this.onConnection.bind(this));

        setInterval(() => this.clearStaleAndFinishedGames(), 30 * 1000);

        this.healthServer = new HealthServer(this);
        this.healthServer.start();

        if (process.env.SCENARIO) {
            import('../devtools/scenario/host.js')
                .then(({ install }) =>
                    install(this, process.env.SCENARIO, process.env.SCENARIO_USERS)
                )
                .catch((err) => logger.error('Unable to start the scenario:', err));
        }
    }

    debugDump() {
        var games = _.map(this.games, (game) => {
            var players = _.map(game.playersAndSpectators, (player) => {
                return {
                    name: player.name,
                    left: player.left,
                    disconnected: player.disconnected,
                    longDisconnected: player.longDisconnected,
                    id: player.id,
                    spectator: player.isSpectator()
                };
            });

            return {
                name: game.name,
                players: players,
                id: game.id,
                started: game.started,
                startedAt: game.startedAt
            };
        });

        return {
            games: games,
            gameCount: _.size(this.games)
        };
    }

    handleError(game, e) {
        logger.error(e);

        let gameState = game.getState();
        let debugData = {};

        if (e.message.includes('Maximum call stack')) {
            debugData.badSerializaton = detectBinary(gameState);
        } else {
            debugData.game = gameState;
            debugData.game.players = undefined;

            debugData.messages = game.getPlainTextLog();
            debugData.game.messages = undefined;

            _.each(game.getPlayers(), (player) => {
                debugData[player.name] = player.getState(player);
            });
        }

        Sentry.captureException(e, { extra: { extra: debugData } });

        if (game) {
            game.addMessage(
                'A Server error has occured processing your game state, apologies.  Your game may now be in an inconsistent state, or you may be able to continue.  The error has been logged.'
            );
        }
    }

    removeGame(game, reason) {
        game.stopClocks();
        delete this.games[game.id];

        if (game.started && !game.finishedAt) {
            logger.info(
                'game %s closed unfinished (%s): %s',
                game.id,
                reason,
                describePlayers(game)
            );
            game.inactivityHandler.finishAll('game closed');
        }

        this.logInactivity(game);
    }

    logInactivity(game) {
        for (const report of game.inactivityHandler.takeReports()) {
            logger.info(
                "game %s waited on '%s' alone for %ds, ended: %s, disconnected for %ds",
                game.id,
                report.player,
                Math.round(report.waited / 1000),
                report.ended,
                Math.round(report.disconnectedFor / 1000)
            );
        }
    }

    closeGame(game, reason) {
        for (let player of Object.values(game.getPlayersAndSpectators())) {
            if (player.socket) {
                player.socket.tIsClosing = true;
                player.socket.send('cleargamestate');
                player.socket.disconnect();
            }
        }

        this.removeGame(game, reason);
        this.gameSocket.send('GAMECLOSED', { game: game.id });
    }

    clearStaleAndFinishedGames() {
        // 20 minutes
        const timeout = 20 * 60 * 1000;
        // 1 minute remaining
        const warning = 1 * 60 * 1000;

        for (const game of Object.values(this.games)) {
            if (game.finishedAt) {
                const timeElapsed = Date.now() - game.finishedAt;
                if (timeElapsed > timeout) {
                    game.addAlert('warning', 'Game has closed');
                    logger.info('closed finished game %s due to inactivity', game.id);
                    this.sendGameState(game);
                    this.closeGame(game, 'finished');
                    continue;
                }
                // Sends a warning to game before closing due to timeout
                if (timeElapsed > timeout - warning) {
                    const timeRemaining = timeout - timeElapsed;
                    game.addAlert(
                        'warning',
                        'Game will close in {0}',
                        TextHelper.duration(timeRemaining / 1000)
                    );
                    this.sendGameState(game);
                    continue;
                }
            }

            this.logInactivity(game);

            if (game.isAbandoned()) {
                this.closeGame(game, 'abandoned');
            }
        }
    }

    runAndCatchErrors(game, func) {
        try {
            func();
        } catch (e) {
            this.handleError(game, e);

            this.sendGameState(game);
        }
    }

    findGameForUser(username) {
        return _.find(this.games, (game) => {
            var player = game.playersAndSpectators[username];

            if (!player || player.left) {
                return false;
            }

            return true;
        });
    }

    sendGameState(game, onlyFor) {
        let sentStates = this.sentStates.get(game);
        if (!sentStates) {
            sentStates = new Map();
            this.sentStates.set(game, sentStates);
        }

        const players = game.getPlayersAndSpectators();
        for (const name of sentStates.keys()) {
            const player = players[name];
            if (!player || player.left || game.isDisconnected(player) || !player.socket) {
                sentStates.delete(name);
            }
        }

        for (const player of Object.values(players)) {
            if (
                player.left ||
                game.isDisconnected(player) ||
                !player.socket ||
                (onlyFor && player.name !== onlyFor)
            ) {
                continue;
            }

            const board = game.getState(player.name);
            delete board.messages;
            board.handledMessages = this.handledMessages.get(player.socket) ?? 0;
            const state = snapshotGameState(board);
            const messages = game.gameChat.messages;
            const sent = sentStates.get(player.name);

            if (
                sent?.socket === player.socket &&
                sent.messages === messages &&
                messages.length >= sent.messageCount
            ) {
                const delta = diffGameState(sent.state, state) ?? {};
                if (messages.length > sent.messageCount) {
                    delta.messages = appendDelta(
                        sent.messageCount,
                        snapshotGameState(game.gameChat.getMessagesForClient(sent.messageCount))
                    );
                }
                if (Object.keys(delta).length > 0) {
                    player.socket.send('gamestatediff', delta);
                }
            } else {
                player.socket.send('gamestate', {
                    ...state,
                    messages: snapshotGameState(game.gameChat.getMessagesForClient())
                });
            }

            sentStates.set(player.name, {
                socket: player.socket,
                state,
                messages,
                messageCount: messages.length
            });
        }
    }

    // Refused rather than connected and then dropped, as the client only retries a refused connection
    handshake(socket, next) {
        try {
            socket.request.user = jwt.verify(socket.handshake.auth.token, config.secret);
        } catch (err) {
            logger.info('refused game connection: %s', err.message);
            next(new Error(UnauthorizedError));
            return;
        }

        next();
    }

    gameOver(game) {
        logger.info(
            'game %s over, winner: %s, reason: %s: %s',
            game.id,
            game.results?.winner ?? 'nobody',
            game.results?.winReason,
            describePlayers(game)
        );

        this.gameSocket.send('GAMEOVER', {
            game: game.getSaveState()
        });
    }

    rematch(game) {
        this.gameSocket.send('REMATCH', { game: game.getSaveState() });

        for (let player of Object.values(game.getPlayersAndSpectators())) {
            if (player.left || player.disconnected || !player.socket) {
                continue;
            }

            player.socket.send('cleargamestate');
            player.socket.leaveChannel(game.id);
            player.left = true; // So they don't get game state sent after the /rematch command is issued
        }

        this.removeGame(game, 'rematch');
    }

    onStartGame(pendingGame) {
        let game = new Game(pendingGame, {
            router: this,
            titleCardData: this.titleCardData,
            cardData: this.cardData,
            packData: this.packData,
            restrictedListData: this.restrictedListData
        });
        game.on('sendGameState', () => {
            this.sendGameState(game);
        });
        game.on('problemReportRequested', (report) => this.requestProblemReport(game, report));
        this.games[pendingGame.id] = game;

        game.started = true;
        for (let player of Object.values(pendingGame.players)) {
            game.selectDeck(player.name, player.deck);
        }

        game.initialise();
        if (pendingGame.rematch) {
            game.addAlert('info', 'The rematch is ready');
        }
    }

    onSpectator(pendingGame, user) {
        var game = this.games[pendingGame.id];
        if (!game) {
            return;
        }

        game.watch('TBA', user);

        this.sendGameState(game);
    }

    onGameSync(callback) {
        var gameSummaries = _.map(this.games, (game) => {
            var retGame = game.getSummary(undefined, { fullData: true });
            retGame.password = game.password;

            return retGame;
        });

        logger.info('syncing %d games', _.size(gameSummaries));

        callback(gameSummaries);
    }

    onFailedConnect(gameId, username) {
        var game = this.findGameForUser(username);
        if (!game || game.id !== gameId) {
            return;
        }

        game.failedConnect(username);

        if (game.isEmpty()) {
            this.removeGame(game, 'connection failed');

            this.gameSocket.send('GAMECLOSED', { game: game.id });
        }

        this.sendGameState(game);
    }

    onCloseGame(gameId) {
        let game = this.games[gameId];
        if (!game) {
            return;
        }

        for (let player of Object.values(game.getPlayersAndSpectators())) {
            if (!player.socket) {
                continue;
            }

            player.socket.send('cleargamestate');
            player.socket.leaveChannel(game.id);
        }

        this.removeGame(game, 'closed by lobby');
        this.gameSocket.send('GAMECLOSED', { game: game.id });
    }

    onCardData(cardData) {
        this.titleCardData = cardData.titleCardData;
        this.cardData = cardData.cardData;
        this.packData = cardData.packData;
        this.restrictedListData = cardData.restrictedListData;
    }

    onConnection(ioSocket) {
        if (!ioSocket.request.user) {
            logger.info('socket connected with no user, disconnecting');
            ioSocket.disconnect();
            return;
        }

        ioSocket.on('ping', (cb) => {
            if (typeof cb === 'function') cb(Date.now());
        });

        var game = this.findGameForUser(ioSocket.request.user.username);
        if (!game) {
            logger.info('No game for %s, disconnecting', ioSocket.request.user.username);
            ioSocket.emit('cleargamestate');
            ioSocket.disconnect();
            return;
        }

        var socket = new Socket(ioSocket, { config: config });

        var player = game.playersAndSpectators[socket.user.username];
        if (!player) {
            return;
        }

        player.lobbyId = player.id;
        player.id = socket.id;
        player.connectionSucceeded = true;
        if (!player.isSpectator()) {
            if (game.isDisconnected(player)) {
                logger.info(
                    "user '%s' reconnected to game after %ds",
                    socket.user.username,
                    Math.round(game.disconnectHandler.disconnectedFor(player) / 1000)
                );
                game.reconnect(socket, player.name);
            } else {
                game.addAlert('info', '{0} has connected to the game server', player);
            }
        }

        socket.joinChannel(game.id);

        player.socket = socket;

        this.sendGameState(game);

        socket.registerEvent('game', this.onGameMessage.bind(this));
        socket.registerEvent('resync', this.onResync.bind(this));
        socket.registerEvent('typing', this.onTyping.bind(this));
        socket.registerEvent('report', this.onReport.bind(this));
        socket.on('disconnect', this.onSocketDisconnected.bind(this));
    }

    onReport(socket, request, ack) {
        const reply = typeof ack === 'function' ? ack : () => {};
        const { report, error } = parseReport(request);
        if (error) {
            reply({ success: false, message: error });
            return;
        }

        const username = socket.user.username;
        const game = this.findGameForUser(username);
        let target;
        if (game && request.source === 'game') {
            target = chatReportTarget('game', game, request.messageId, username);
        } else if (
            game &&
            request.source === 'user' &&
            game.playersAndSpectators[request.username]
        ) {
            target = userReportTarget(request.username, game);
        }

        if (!target) {
            reply({ success: false, message: ReportErrors.notfound });
            return;
        }

        const requestId = randomUUID();
        const timer = setTimeout(() => {
            this.pendingReports.delete(requestId);
            reply({ success: false, message: ReportErrors.failed });
        }, ReportReplyTimeout);
        this.pendingReports.set(requestId, { reply, timer });

        this.gameSocket.send('REPORT', {
            requestId,
            reporter: username,
            reporterId: socket.user._id,
            target,
            report
        });
    }

    onReportResult({ requestId, ...result }) {
        const pending = this.pendingReports.get(requestId);
        if (!pending) {
            return;
        }

        clearTimeout(pending.timer);
        this.pendingReports.delete(requestId);
        pending.reply(result);
    }

    onRemoveSpectator(gameId, username) {
        const game = this.games[gameId];
        const spectator = game?.playersAndSpectators[username];
        if (!spectator?.socket || !spectator.isSpectator()) {
            return;
        }

        this.onLeaveGame(spectator.socket);
        spectator.socket.disconnect();
    }

    onChatBan(username, chatBanned) {
        for (const game of Object.values(this.games)) {
            const player = game.playersAndSpectators[username];
            if (player?.user) {
                player.user.chatBanned = chatBanned;
            }
        }
    }

    onTyping(socket) {
        const game = this.findGameForUser(socket.user.username);
        const typist = game?.playersAndSpectators[socket.user.username];
        if (!typist || (typist.isSpectator() && game.muteSpectators)) {
            return;
        }

        const now = Date.now();
        if (now - (typist.typingSentAt ?? 0) < 1000) {
            return;
        }
        typist.typingSentAt = now;

        for (const other of Object.values(game.getPlayersAndSpectators())) {
            if (other !== typist && other.socket && !other.left && !game.isDisconnected(other)) {
                other.socket.send('typing', typist.name);
            }
        }
    }

    onSocketDisconnected(socket, reason) {
        let game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        logger.info("user '%s' disconnected from a game: %s", socket.user.username, reason);

        let player = game.playersAndSpectators[socket.user.username];
        if (player.id !== socket.id) {
            return;
        }

        let isSpectator = player && player.isSpectator();

        game.disconnect(socket.user.username);

        if (!socket.tIsClosing) {
            if (game.isEmpty()) {
                this.removeGame(game, 'everyone disconnected');

                this.gameSocket.send('GAMECLOSED', { game: game.id });
            } else if (isSpectator) {
                this.gameSocket.send('PLAYERLEFT', {
                    gameId: game.id,
                    game: game.getSaveState(),
                    player: socket.user.username,
                    spectator: true
                });
            }
        }

        this.sendGameState(game);
    }

    onLeaveGame(socket) {
        var game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        let player = game.playersAndSpectators[socket.user.username];
        let isSpectator = player.isSpectator();

        game.leave(socket.user.username);

        if (!isSpectator) {
            logger.info(
                "user '%s' left game %s: %s",
                socket.user.username,
                game.id,
                describePlayers(game)
            );
        }

        this.gameSocket.send('PLAYERLEFT', {
            gameId: game.id,
            game: game.getSaveState(),
            player: socket.user.username,
            spectator: isSpectator
        });

        socket.send('cleargamestate');
        socket.leaveChannel(game.id);

        if (game.isEmpty()) {
            this.removeGame(game, 'everyone left');

            this.gameSocket.send('GAMECLOSED', { game: game.id });
        }
    }

    onResync(socket) {
        const game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        this.sentStates.get(game)?.delete(socket.user.username);
        this.sendGameState(game);
    }

    onGameMessage(socket, command, ...args) {
        // Counted even when dropped, as the client counts every message it sends
        this.handledMessages.set(socket, (this.handledMessages.get(socket) ?? 0) + 1);

        var game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        if (command !== 'leavegame' && !GameCommands.isCommand(command)) {
            this.sendGameState(game, socket.user.username);
            return;
        }

        this.runAndCatchErrors(game, () => {
            if (command === 'leavegame') {
                this.onLeaveGame(socket);
            } else {
                const result = game.commands[command](socket.user.username, ...args);
                if (command === 'reportProblem' && result) {
                    this.requestProblemReport(game, result);
                } else if (command === 'describeProblem' && result) {
                    this.describeProblemReport(game, result);
                } else if (command === 'cancelProblemReport' && result) {
                    this.getPendingProblemReports(game).delete(result.reporter);
                }
            }

            if (!game.isEmpty(false)) {
                game.continue();
            }

            this.sendGameState(game);
        });
    }

    // A player's report is snapshotted when they open the report dialog, so it shows the game as
    // it was when they saw the problem, but is only saved once they describe it.
    requestProblemReport(game, report) {
        report.serverVersion = this.gameSocket.version;
        if (report.source === 'report' && !report.description) {
            this.getPendingProblemReports(game).set(report.reporter, report);
            return;
        }

        this.gameSocket.send('REPORTPROBLEM', { gameId: game.id, report });
    }

    getPendingProblemReports(game) {
        if (!this.pendingProblemReports.has(game)) {
            this.pendingProblemReports.set(game, new Map());
        }

        return this.pendingProblemReports.get(game);
    }

    describeProblemReport(game, { reporter, description }) {
        const pending = this.getPendingProblemReports(game);
        const report = pending.get(reporter);
        if (!report || !description) {
            return;
        }

        pending.delete(reporter);
        report.description = description;
        this.gameSocket.send('REPORTPROBLEM', { gameId: game.id, report });
    }

    onProblemReportSaved(gameId, reportId) {
        const game = this.games[gameId];
        if (!game) {
            return;
        }

        game.addAlert(
            'info',
            'Problem report saved. Include report ID {0} when contacting support.',
            reportId
        );
        this.sendGameState(game);
    }

    onProblemReportFailed(gameId) {
        const game = this.games[gameId];
        if (!game) {
            return;
        }

        game.addAlert('danger', 'Could not save the problem report');
        this.sendGameState(game);
    }
}

export default GameServer;
