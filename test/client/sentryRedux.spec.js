import { configureStore } from '@reduxjs/toolkit';
import auth, { accountLoggedIn } from '../../client/redux/reducers/auth.js';
import lobby, { sendWatchGameMessage } from '../../client/redux/reducers/lobby.js';
import { actionForSentry, stateForSentry } from '../../client/sentryRedux.js';

describe('what the store sends to Sentry', function () {
    it('names a request without its arguments or response', function () {
        const action = {
            type: 'api/executeMutation/fulfilled',
            payload: { user: { email: 'secret@example.com' }, token: 'secret' },
            meta: {
                requestStatus: 'fulfilled',
                arg: {
                    endpointName: 'login',
                    originalArgs: { username: 'secret', password: 'secret' }
                }
            }
        };

        const sent = actionForSentry(action);

        expect(sent.endpointName).toBe('login');
        expect(sent.requestStatus).toBe('fulfilled');
        expect(JSON.stringify(sent)).not.toContain('secret');
    });

    it('keeps the game a player asked to watch', function () {
        expect(actionForSentry(sendWatchGameMessage('game-1')).gameId).toBe('game-1');
    });

    it('leaves the query out of a path', function () {
        const sent = actionForSentry({
            type: 'navigate',
            payload: { newPath: '/reset-password?token=secret', search: '?token=secret' }
        });

        expect(sent.path).toBe('/reset-password');
        expect(JSON.stringify(sent)).not.toContain('secret');
    });

    it('copes with actions that have no payload or a plain one', function () {
        expect(actionForSentry({ type: 'a' }).type).toBe('a');
        expect(actionForSentry({ type: 'a', payload: null }).type).toBe('a');
        expect(JSON.stringify(actionForSentry({ type: 'a', payload: 'secret' }))).not.toContain(
            'secret'
        );
    });

    it('leaves the account, players and chat out of the state', function () {
        vi.stubGlobal('localStorage', { setItem: vi.fn() });
        const store = configureStore({
            reducer: { auth, lobby },
            preloadedState: {
                lobby: {
                    connected: true,
                    users: [{ name: 'secret' }],
                    messages: [{ message: 'secret' }],
                    currentGame: { id: 'game-1', started: true, owner: 'secret' }
                }
            }
        });
        store.dispatch(accountLoggedIn({ email: 'secret' }, 'secret', { token: 'secret' }));
        vi.unstubAllGlobals();

        const sent = stateForSentry(store.getState());

        expect(sent.lobby.connected).toBe(true);
        expect(sent.lobby.gameId).toBe('game-1');
        expect(JSON.stringify(sent)).not.toContain('secret');
    });
});
