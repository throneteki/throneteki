import { v1 as uuidv1 } from 'uuid';
import _ from 'underscore';
import crypto from 'crypto';
import logger from './log.js';
import GameChat from './game/gamechat.js';
import { getPublicEvent } from './util.js';

class PendingGame {
    constructor(owner, instance, details) {
        this.owner = owner;
        this.instance = instance;
        this.players = {};
        this.spectators = {};
        this.id = uuidv1();
        this.name = details.name;
        this.event = details.event || { _id: 'none' };
        this.restrictedList = details.restrictedList;
        this.allowSpectators = details.allowSpectators;
        this.showHand = details.showHand;
        this.gamePrivate = details.gamePrivate;
        this.gameFormat = details.gameFormat;
        this.gameVariant = details.gameVariant;
        this.gameType = details.gameType;
        this.createdAt = new Date();
        this.gameChat = new GameChat();
        this.useGameTimeLimit = details.useGameTimeLimit;
        this.gameTimeLimit = details.gameTimeLimit;
        this.muteSpectators = details.muteSpectators;
        this.useChessClocks = details.useChessClocks;
        this.chessClockTimeLimit = details.chessClockTimeLimit;
        this.chessClockDelay = details.chessClockDelay;
        this.started = false;
        if (this.gameFormat === 'joust') {
            this.maxPlayers = 2;
        } else if (this.gameFormat === 'melee') {
            this.maxPlayers = details.maxPlayers || 4;
            this.randomSeats = details.randomSeats;
            this.allowMultipleWinners = details.allowMultipleWinners;
        }
    }

    // Getters
    getPlayersAndSpectators() {
        return Object.assign({}, this.players, this.spectators);
    }

    getPlayers() {
        return this.players;
    }

    getSpectators() {
        return Object.values(this.spectators);
    }

    getPlayerOrSpectator(playerName) {
        return this.getPlayersAndSpectators()[playerName];
    }

    getPlayerByName(playerName) {
        return this.players[playerName];
    }

    getSaveState() {
        var players = _.map(this.getPlayers(), (player) => {
            return {
                agendas: player.agendas
                    ? player.agendas.map((agenda) => agenda.cardData.name)
                    : undefined,
                faction: player.faction.cardData.name,
                name: player.name
            };
        });

        return {
            gameId: this.id,
            gameFormat: this.gameFormat,
            gameVariant: this.gameVariant,
            gameType: this.gameType,
            players: players,
            startedAt: this.createdAt
        };
    }

    // Helpers
    setupFaction(player, faction) {
        player.faction = {};
        player.faction.cardData = faction;
        player.faction.cardData.code = faction.value;
        player.faction.cardData.type = 'faction';
        player.faction.cardData.strength = 0;
    }

    setupAgendas(player, agenda, ...additional) {
        if (!agenda) {
            return;
        }

        player.agendas = [agenda, ...additional].map((agenda) => ({ cardData: { code: agenda } }));
    }

    // Actions
    addMessage() {
        this.gameChat.addMessage(...arguments);
    }

    async addPlayer(id, user, deckService) {
        if (!user) {
            logger.error('Tried to add a player to a game that did not have a user object');
            return;
        }

        this.players[user.username] = {
            id: id,
            name: user.username,
            user: user,
            owner: this.owner.username === user.username,
            seatNo: Object.values(this.players || {}).length + 1
        };

        // Force deck selection if deck used for locked event
        if (this.event?.lockDecks) {
            const lockedDeck = await deckService.getDeckForEvent(
                user.username,
                this.event._id.toString()
            );
            if (lockedDeck) {
                this.selectDeck(user.username, lockedDeck);
            }
        }
    }

    addSpectator(id, user) {
        this.spectators[user.username] = {
            id: id,
            name: user.username,
            user: user
        };
    }

    async newGame(id, user, password, join, deckService) {
        if (password && typeof password === 'string') {
            this.password = crypto.createHash('md5').update(password).digest('hex');
        }

        if (join) {
            await this.addPlayer(id, user, deckService);
        }
    }

    isPasswordCorrect(password) {
        if (typeof password !== 'string') {
            return false;
        }

        return crypto.createHash('md5').update(password).digest('hex') === this.password;
    }

    isValidEventSpectator(user) {
        if (!this.event || !Array.isArray(this.event.validSpectators)) {
            return true;
        }

        return this.event.validSpectators.some(
            (name) => typeof name === 'string' && name.toLowerCase() === user.username.toLowerCase()
        );
    }

    // Either way round, so neither can join or watch the other's game, even with its link
    isUserBlocked(user) {
        const hasBlocked = (blocker, blocked) =>
            (blocker.blockList || []).includes(blocked.username.toLowerCase());
        const blocks = (other) => hasBlocked(other, user) || hasBlocked(user, other);

        return (
            blocks(this.owner) ||
            Object.values(this.players).some((player) => !player.left && blocks(player.user))
        );
    }

    async join(id, user, password, deckService) {
        if (_.size(this.players) === this.maxPlayers || this.started) {
            return 'Game full';
        }

        if (this.isUserBlocked(user)) {
            return 'Cannot join game';
        }

        if (this.password && !this.isPasswordCorrect(password)) {
            return 'Incorrect game password';
        }

        this.addMessage('{0} has joined the game', user.username);
        await this.addPlayer(id, user, deckService);

        if (!this.isOwner(this.owner.username)) {
            let otherPlayer = Object.values(this.players).find(
                (player) => player.name !== this.owner.username
            );

            if (otherPlayer) {
                this.owner = otherPlayer.user;
                otherPlayer.owner = true;
            }
        }
    }

    watch(id, user, password) {
        if (user && user.permissions && user.permissions.canManageGames) {
            this.addSpectator(id, user);
            this.addMessage('{0} has joined the game as a spectator', user.username);

            return;
        }

        if (!this.allowSpectators) {
            return 'Join not permitted';
        }

        if (this.isUserBlocked(user)) {
            return 'Cannot join game';
        }

        if (this.password && !this.isPasswordCorrect(password)) {
            return 'Incorrect game password';
        }

        //check if the game has an event selected that restricts spectators
        if (!this.isValidEventSpectator(user)) {
            return 'You are not a valid spectator for this event';
        }

        this.addSpectator(id, user);
        this.addMessage('{0} has joined the game as a spectator', user.username);
    }

    leave(playerName) {
        let player = this.getPlayerOrSpectator(playerName);
        if (!player) {
            return;
        }

        if (!this.started) {
            this.addMessage('{0} has left the game', playerName);
        }

        if (this.players[playerName]) {
            if (this.started) {
                this.players[playerName].left = true;
            } else {
                this.removeAndResetOwner(playerName);

                delete this.players[playerName];
                this.cleanPendingSeats();
            }
        }

        if (this.spectators[playerName]) {
            delete this.spectators[playerName];
        }
    }

    disconnect(playerName) {
        let player = this.getPlayerOrSpectator(playerName);
        if (!player) {
            return;
        }

        if (!this.started) {
            this.addMessage('{0} has disconnected', playerName);
        }

        if (this.players[playerName]) {
            if (!this.started) {
                this.removeAndResetOwner(playerName);

                delete this.players[playerName];
                this.cleanPendingSeats();
            }
        } else {
            delete this.spectators[playerName];
        }
    }

    cleanPendingSeats() {
        let seatNo = 1;
        Object.values(this.players)
            .sort((a, b) => a.seatNo - b.seatNo)
            .forEach((player) => {
                player.seatNo = seatNo++;
            });
    }

    chat(playerName, message) {
        let player = this.getPlayerOrSpectator(playerName);
        if (!player) {
            return;
        }

        if (player.user?.chatBanned) {
            return;
        }

        this.gameChat.addChatMessage('{0} {1}', player, message);
    }

    selectDeck(playerName, deck) {
        var player = this.getPlayerByName(playerName);
        if (!player) {
            return;
        }

        if (player.deck) {
            player.deck.selected = false;
        }

        player.deck = deck;
        player.deck.selected = true;

        this.setupFaction(player, deck.faction);
        this.setupAgendas(player, deck.agenda, ...(deck.bannerCards ?? []));
    }

    // interrogators
    isEmpty() {
        return !_.any(this.getPlayersAndSpectators(), (player) =>
            this.hasActivePlayer(player.name)
        );
    }

    isOwner(playerName) {
        let player = this.players[playerName];

        if (!player || !player.owner) {
            return false;
        }

        return true;
    }

    removeAndResetOwner(playerName) {
        if (this.isOwner(playerName)) {
            let otherPlayer = _.find(this.players, (player) => player.name !== playerName);

            if (otherPlayer) {
                this.owner = otherPlayer.user;
                otherPlayer.owner = true;
            }
        }
    }

    hasActivePlayer(playerName) {
        return (
            (this.players[playerName] &&
                !this.players[playerName].left &&
                !this.players[playerName].disconnected) ||
            this.spectators[playerName]
        );
    }

    isVisibleFor(user) {
        if (!user) {
            return true;
        }

        if (user.permissions && user.permissions.canManageGames) {
            return true;
        }

        return !this.isUserBlocked(user);
    }

    // Summary
    getSummary(activePlayer) {
        var playerSummaries = {};
        var playersInGame = _.filter(this.players, (player) => !player.left);

        _.each(playersInGame, (player) => {
            var deck = undefined;

            if (activePlayer === player.name && player.deck) {
                deck = {
                    name: player.deck.name,
                    selected: player.deck.selected,
                    status: player.deck.status,
                    locked: player.deck.locked,
                    faction: player.deck.faction
                };
            } else if (player.deck) {
                deck = { selected: player.deck.selected, status: player.deck.status };
            } else {
                deck = {};
            }

            //the agenda and faction should only be sent to the client if
            //1. the game is NOT private
            //2. the game has started
            //3. agenda and faction are actually not undefined
            let agendas = [undefined];
            if (!this.gamePrivate && this.started && player.agendas) {
                agendas = player.agendas.map((card) => card.cardData.code);
            }
            let faction;
            if (!this.gamePrivate && this.started && player.faction) {
                faction = player.faction.cardData.code;
            }

            playerSummaries[player.name] = {
                agendas: agendas,
                deck: activePlayer ? deck : {},
                faction: faction,
                id: player.id,
                left: player.left,
                name: player.name,
                owner: player.owner,
                role: player.user.role,
                settings: player.user.settings,
                seatNo: player.seatNo
            };
        });

        return {
            allowSpectators: this.allowSpectators,
            createdAt: this.createdAt,
            gamePrivate: this.gamePrivate,
            gameFormat: this.gameFormat,
            gameVariant: this.gameVariant,
            gameType: this.gameType,
            maxPlayers: this.maxPlayers,
            randomSeats: this.randomSeats,
            allowMultipleWinners: this.allowMultipleWinners,
            event: getPublicEvent(this.event),
            full: Object.values(this.players).length >= this.maxPlayers,
            id: this.id,
            messages: activePlayer ? this.gameChat.getMessagesForClient() : undefined,
            name: this.name,
            needsPassword: !!this.password,
            node: this.node ? this.node.identity : undefined,
            owner: this.owner.username,
            players: playerSummaries,
            restrictedList: this.restrictedList && {
                _id: this.restrictedList._id,
                name: this.restrictedList.name,
                format: this.restrictedList.format,
                variant: this.restrictedList.variant
            },
            showHand: this.showHand,
            started: this.started,
            spectators: _.map(this.spectators, (spectator) => {
                return {
                    id: spectator.id,
                    name: spectator.name,
                    settings: spectator.settings
                };
            }),
            useGameTimeLimit: this.useGameTimeLimit,
            gameTimeLimit: this.gameTimeLimit,
            muteSpectators: this.muteSpectators,
            useChessClocks: this.useChessClocks,
            chessClockTimeLimit: this.chessClockTimeLimit,
            chessClockDelay: this.chessClockDelay
        };
    }

    getStartGameDetails() {
        const players = {};

        for (let playerDetails of Object.values(this.players)) {
            const { name, user, ...rest } = playerDetails;
            players[name] = {
                name,
                user: user.getGameNodeDetails(),
                ...rest
            };
        }

        const spectators = {};
        for (let spectatorDetails of Object.values(this.spectators)) {
            const { name, user, ...rest } = spectatorDetails;
            spectators[name] = {
                name,
                user: user.getGameNodeDetails(),
                ...rest
            };
        }

        return {
            instance: this.instance,
            allowSpectators: this.allowSpectators,
            createdAt: this.createdAt,
            event: this.event,
            gamePrivate: this.gamePrivate,
            gameFormat: this.gameFormat,
            gameVariant: this.gameVariant,
            gameType: this.gameType,
            id: this.id,
            name: this.name,
            owner: this.owner.getGameNodeDetails(),
            players,
            maxPlayers: this.maxPlayers,
            randomSeats: this.randomSeats,
            allowMultipleWinners: this.allowMultipleWinners,
            restrictedList: this.restrictedList,
            showHand: this.showHand,
            spectators,
            useGameTimeLimit: this.useGameTimeLimit,
            gameTimeLimit: this.gameTimeLimit,
            muteSpectators: this.muteSpectators,
            useChessClocks: this.useChessClocks,
            chessClockTimeLimit: this.chessClockTimeLimit,
            chessClockDelay: this.chessClockDelay
        };
    }
}

export default PendingGame;
