import jwt from 'jsonwebtoken';
import config from 'config';
import Game from '../../server/game/game.js';
import GameServer from '../../server/gamenode/gameserver.js';
import GameRouter from '../../server/gamerouter.js';
import logger from '../../server/log.js';
import { UnauthorizedError } from '../../shared/socketErrors.js';

describe('getting back into a game', function () {
    beforeEach(function () {
        vi.useFakeTimers();

        this.newGame = (id) => {
            const game = new Game(
                { id, allowSpectators: true, owner: {}, maxPlayers: 2 },
                { router: { playerLeft: vi.fn(), gameOver: vi.fn() } }
            );
            game.join('1', { username: 'foo', settings: {} });
            game.join('2', { username: 'bar', settings: {} });
            game.started = true;
            return game;
        };

        this.server = Object.assign(Object.create(GameServer.prototype), {
            games: {},
            sentStates: new WeakMap(),
            handledMessages: new WeakMap(),
            gameSocket: { send: vi.fn() }
        });
        this.addGame = (game) => {
            this.server.games[game.id] = game;
            return game;
        };
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    describe('closing games nobody is in', function () {
        beforeEach(function () {
            this.game = this.addGame(this.newGame('game-1'));
            this.game.disconnect('foo');
            this.game.disconnect('bar');
        });

        it('keeps a game whose players have all been disconnected for less than 5 minutes', function () {
            vi.advanceTimersByTime(5 * 60 * 1000 - 1000);
            this.server.clearStaleAndFinishedGames();

            expect(this.server.games['game-1']).toBe(this.game);
        });

        it('closes a game whose players have all been disconnected for 5 minutes', function () {
            vi.advanceTimersByTime(5 * 60 * 1000);
            this.server.clearStaleAndFinishedGames();

            expect(this.server.games['game-1']).toBeUndefined();
            expect(this.server.gameSocket.send).toHaveBeenCalledWith('GAMECLOSED', {
                game: 'game-1'
            });
        });

        it('keeps a game a player reconnected to', function () {
            vi.advanceTimersByTime(4 * 60 * 1000);
            this.game.reconnect({ id: '3' }, 'foo');
            vi.advanceTimersByTime(60 * 1000);
            this.server.clearStaleAndFinishedGames();

            expect(this.server.games['game-1']).toBe(this.game);
        });

        it('closes a game once every player has left', function () {
            this.game.playersAndSpectators.foo.left = true;
            this.game.playersAndSpectators.bar.left = true;
            this.server.clearStaleAndFinishedGames();

            expect(this.server.games['game-1']).toBeUndefined();
        });

        it('keeps a game a spectator is watching', function () {
            this.game.watch('5', { username: 'baz', settings: {} });
            vi.advanceTimersByTime(5 * 60 * 1000);
            this.server.clearStaleAndFinishedGames();

            expect(this.server.games['game-1']).toBe(this.game);
        });

        it('checks the games after one about to close for being finished', function () {
            const finished = this.newGame('game-0');
            finished.finishedAt = Date.now();
            this.server.games = { 'game-0': finished, 'game-1': this.game };
            vi.advanceTimersByTime(19 * 60 * 1000 + 30 * 1000);
            this.server.clearStaleAndFinishedGames();

            expect(this.server.games['game-0']).toBe(finished);
            expect(this.server.games['game-1']).toBeUndefined();
        });
    });

    describe('logging how games end', function () {
        beforeEach(function () {
            this.log = vi.spyOn(logger, 'info').mockImplementation(() => {});
            this.game = this.addGame(this.newGame('game-1'));
        });

        afterEach(function () {
            this.log.mockRestore();
        });

        it('logs a game closed unfinished, with the state of each player', function () {
            this.game.playersAndSpectators.foo.left = true;
            this.game.disconnect('bar');
            vi.advanceTimersByTime(5 * 60 * 1000);
            this.server.clearStaleAndFinishedGames();

            expect(this.log).toHaveBeenCalledWith(
                'game %s closed unfinished (%s): %s',
                'game-1',
                'abandoned',
                'foo left; bar disconnected for 300s'
            );
        });

        it('logs a long wait on one player when the game closes', function () {
            const bar = this.game.playersAndSpectators.bar;
            this.game.inactivityHandler.waits.set(bar, { since: Date.now() });
            vi.advanceTimersByTime(4 * 60 * 1000);
            this.server.closeGame(this.game, 'closed by lobby');

            expect(this.log).toHaveBeenCalledWith(
                'game %s closed unfinished (%s): %s',
                'game-1',
                'closed by lobby',
                'foo playing; bar waited on alone for 240s'
            );
            expect(this.log).toHaveBeenCalledWith(
                "game %s waited on '%s' alone for %ds, ended: %s, disconnected for %ds",
                'game-1',
                'bar',
                240,
                'game closed',
                0
            );
        });

        it('does not log a game that never started', function () {
            this.game.started = false;
            this.server.closeGame(this.game, 'closed by lobby');

            expect(this.log).not.toHaveBeenCalled();
        });
    });

    describe('telling the other players about a disconnection', function () {
        beforeEach(function () {
            this.game = this.newGame('game-1');
            this.alerts = [];
            vi.spyOn(this.game, 'addAlert').mockImplementation((type, message) =>
                this.alerts.push(message)
            );
            this.game.disconnect('foo');
        });

        it('says nothing about a connection that comes back within 5 seconds', function () {
            vi.advanceTimersByTime(4000);
            this.game.reconnect({ id: '3' }, 'foo');
            vi.advanceTimersByTime(60 * 1000);

            expect(this.alerts).toEqual([]);
            expect(this.game.isDisconnected(this.game.playersAndSpectators.foo)).toBe(false);
        });

        it('treats the player as disconnected straight away', function () {
            expect(this.game.isDisconnected(this.game.playersAndSpectators.foo)).toBe(true);
        });

        it('announces the disconnection after 5 seconds, and the reconnection after it', function () {
            vi.advanceTimersByTime(5000);
            expect(this.alerts).toEqual([
                '{0} has disconnected. The game will wait up to {1} for them to reconnect'
            ]);

            this.game.reconnect({ id: '3' }, 'foo');
            expect(this.alerts.at(-1)).toBe('{0} has reconnected');
        });

        it('still lets the opponent leave 30 seconds after the disconnection', function () {
            vi.advanceTimersByTime(30 * 1000 - 1);
            expect(this.game.isLongDisconnected(this.game.playersAndSpectators.foo)).toBe(false);

            vi.advanceTimersByTime(1);
            expect(this.game.isLongDisconnected(this.game.playersAndSpectators.foo)).toBe(true);
        });
    });

    describe('the game node handshake', function () {
        beforeEach(function () {
            this.handshake = (token) => {
                const socket = { handshake: { auth: { token } }, request: {} };
                const next = vi.fn();
                this.server.handshake(socket, next);
                return { socket, next };
            };
        });

        it('accepts a valid token', function () {
            const token = jwt.sign({ username: 'foo' }, config.secret, { expiresIn: '5m' });
            const { socket, next } = this.handshake(token);

            expect(socket.request.user.username).toBe('foo');
            expect(next).toHaveBeenCalledWith();
        });

        it('refuses an expired token, so the client refreshes it and tries again', function () {
            const token = jwt.sign({ username: 'foo' }, config.secret, { expiresIn: '5m' });
            vi.advanceTimersByTime(6 * 60 * 1000);
            const { socket, next } = this.handshake(token);

            expect(socket.request.user).toBeUndefined();
            expect(next).toHaveBeenCalledWith(new Error(UnauthorizedError));
        });

        it('refuses a missing token', function () {
            const { next } = this.handshake(undefined);

            expect(next).toHaveBeenCalledWith(new Error(UnauthorizedError));
        });
    });

    describe('a game node coming back after timing out', function () {
        beforeEach(function () {
            this.router = Object.assign(Object.create(GameRouter.prototype), {
                keyPrefix: 'test',
                workers: {
                    'node-1': { identity: 'node-1', disconnected: true, disconnectedAt: 0 }
                },
                sendCommand: vi.fn()
            });
            this.receive = (command, arg = {}) =>
                this.router.onMessage(
                    'test:nodemessage',
                    JSON.stringify({ identity: 'node-1', command, arg })
                );
        });

        it('asks the node for its games again', function () {
            this.receive('PONG');

            expect(this.router.workers['node-1'].disconnected).toBe(false);
            expect(this.router.sendCommand).toHaveBeenCalledWith('node-1', 'LOBBYHELLO');
        });

        it('does not ask a node that is saying hello with its games', function () {
            this.router.emit = vi.fn();
            this.receive('HELLO', { games: [] });

            expect(this.router.sendCommand).not.toHaveBeenCalled();
        });

        it('does not ask a node that never timed out', function () {
            this.router.workers['node-1'].disconnected = false;
            this.receive('PONG');

            expect(this.router.sendCommand).not.toHaveBeenCalled();
        });
    });
});
