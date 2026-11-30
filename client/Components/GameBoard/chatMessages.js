export const isChatMessage = (message) =>
    Object.values(message?.message ?? {}).some(
        (fragment) => fragment?.name && fragment.argType === 'player'
    );
