import { configureStore } from '@reduxjs/toolkit';
import auth, { setAuthTokens } from '../../client/redux/reducers/auth.js';
import lobby, { startConnecting } from '../../client/redux/reducers/lobby.js';
import game, {
    gameConnected,
    gameConnectionLost,
    gameReconnecting,
    reconnectGameNow,
    startGameConnecting
} from '../../client/redux/reducers/game.js';
import lobbyMiddleware from '../../client/redux/middleware/lobby.js';

const network = {};

vi.mock('socket.io-client', () => ({
    io: (url, options) => {
        network.auth = options.auth;
        network.handlers = {};
        network.emit = vi.fn();
        return {
            on: (event, callback) => {
                network.handlers[event] = callback;
            },
            io: { on() {} },
            volatile: { emit() {} },
            emit: network.emit,
            disconnect() {}
        };
    }
}));

describe('the lobby connection', function () {
    beforeEach(function () {
        vi.useFakeTimers();
        vi.stubGlobal('localStorage', { setItem() {} });
        vi.stubGlobal('window', { location: { origin: 'http://site', hostname: 'site' } });
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: true,
                json: async () => ({ success: true, data: { token: 'renewed' } })
            }))
        );

        this.actions = [];
        this.store = configureStore({
            reducer: { auth, lobby, game },
            middleware: (getDefaultMiddleware) =>
                getDefaultMiddleware().concat(lobbyMiddleware, () => (next) => (action) => {
                    this.actions.push(action.type);
                    return next(action);
                })
        });
        this.store.dispatch(setAuthTokens('first', { id: '1', username: 'arya', token: 'r' }));
        this.store.dispatch(startConnecting());
    });

    afterEach(function () {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    describe('logging in', function () {
        it('reconnects with a new token', async function () {
            const send = vi.fn();
            await network.auth(send);
            expect(send).toHaveBeenLastCalledWith({ token: 'first' });

            await network.auth(send);
            expect(send).toHaveBeenLastCalledWith({ token: 'renewed' });
        });

        it('does not log in again when the token it connected with still holds', async function () {
            await network.auth(() => {});
            network.handlers.connect();

            expect(network.emit).not.toHaveBeenCalled();
        });

        it('logs in with a token renewed while it was connecting', async function () {
            await network.auth(() => {});
            this.store.dispatch(setAuthTokens('newer', { id: '1', username: 'arya', token: 'r' }));
            network.handlers.connect();

            expect(network.emit).toHaveBeenCalledWith('authenticate', 'newer');
        });
    });

    describe('being handed off to a game', function () {
        beforeEach(function () {
            this.handOff = (details) => {
                this.actions = [];
                network.handlers.handoff({
                    name: 'node1',
                    gameId: 'game1',
                    authToken: 'handed-off',
                    ...details
                });
            };
            this.handOff();
            this.store.dispatch(gameConnected());
        });

        it('leaves a connection to that game alone', function () {
            this.handOff();

            expect(this.actions).not.toContain(startGameConnecting.type);
            expect(this.store.getState().game.connected).toBe(true);
        });

        it('connects to another game', function () {
            this.handOff({ gameId: 'game2' });

            expect(this.actions).toContain(startGameConnecting.type);
        });

        it('connects when the game is on another node', function () {
            this.handOff({ name: 'node2' });

            expect(this.actions).toContain(startGameConnecting.type);
        });

        it('reconnects a lost connection at once, unless it is already trying', function () {
            this.store.dispatch(gameConnectionLost('io server disconnect'));

            this.handOff();
            expect(this.actions).toContain(reconnectGameNow.type);
            expect(this.actions).not.toContain(startGameConnecting.type);

            this.store.dispatch(gameReconnecting());
            this.handOff();
            expect(this.actions).not.toContain(reconnectGameNow.type);
        });
    });
});
