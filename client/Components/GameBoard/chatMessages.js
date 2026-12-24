export const isChatMessage = (message) =>
    Object.values(message?.message ?? {}).some(
        (fragment) => fragment?.name && fragment.argType === 'player'
    );

export const isFromBlockedUser = (message, blockedNames) =>
    message?.type === 'chat' && !!message.from && blockedNames.has(message.from.toLowerCase());
