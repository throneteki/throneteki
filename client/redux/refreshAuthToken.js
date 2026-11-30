import { setAuthTokens } from './reducers/auth';

const attempts = 4;
const retryDelay = 3000;

const requestToken = async (refreshToken) => {
    const response = await fetch('/api/account/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: refreshToken })
    });
    if (!response.ok) {
        throw new Error(`Token refresh failed with status ${response.status}`);
    }
    return response.json();
};

// Retried as the lobby may be restarting along with the game node
const refresh = async (store) => {
    const { refreshToken } = store.getState().auth;
    if (!refreshToken) {
        return;
    }

    for (let attempt = 1; attempt <= attempts; attempt++) {
        try {
            const result = await requestToken(refreshToken);
            if (result.success && store.getState().auth.refreshToken?.id === refreshToken.id) {
                store.dispatch(setAuthTokens(result.data.token, refreshToken));
            }
            return;
        } catch {
            if (attempt < attempts) {
                await new Promise((resolve) => setTimeout(resolve, retryDelay));
            }
        }
    }
};

let refreshing;
const refreshAuthToken = (store) => {
    refreshing ??= refresh(store).finally(() => (refreshing = undefined));
    return refreshing;
};

// The token expires within minutes, so a socket can only use the one it has for its first connection
export const createSocketAuth = (store) => {
    let handshakes = 0;

    return async (send) => {
        const handshake = ++handshakes;
        if (handshake > 1) {
            await refreshAuthToken(store);
        }
        if (handshake === handshakes) {
            send({ token: store.getState().auth.token });
        }
    };
};
