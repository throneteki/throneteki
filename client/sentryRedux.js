// Everything returned here is sent to Sentry, so fields are picked by name: the store and its actions hold login
// tokens, passwords, email addresses and chat.
export const actionForSentry = ({ type, payload, meta }) => ({
    type,
    endpointName: meta?.arg?.endpointName,
    requestStatus: meta?.requestStatus,
    status: payload?.status,
    gameId: payload?.gameId,
    path: payload?.newPath?.split('?')[0]
});

export const stateForSentry = ({ navigation, lobby }) => ({
    path: navigation?.path?.split('?')[0],
    lobby: {
        connected: lobby?.connected,
        connecting: lobby?.connecting,
        pendingAction: lobby?.pendingAction?.kind,
        gameId: lobby?.currentGame?.id,
        gameStarted: lobby?.currentGame?.started
    }
});
