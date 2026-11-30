import { aroundTheTable } from '../seatOrder';

const onBoard = function* (player) {
    for (const card of player?.cardPiles?.cardsInPlay || []) {
        yield card;
        yield* card.attachments || [];
        yield* card.dupes || [];
    }
};

const hasSelectable = (player) => {
    for (const card of onBoard(player)) {
        if (card.selectable) {
            return true;
        }
    }
    return false;
};

export const nameOf = (player) => player?.user?.username ?? player?.name;

export const followTarget = (thisPlayer, otherPlayers) => {
    if (!thisPlayer) {
        return null;
    }
    if (thisPlayer.isActivePrompt) {
        const others = aroundTheTable(thisPlayer, [thisPlayer, ...otherPlayers]).slice(1);
        const choosing = others.find(hasSelectable);
        return nameOf(choosing ?? thisPlayer);
    }
    const acting = otherPlayers.find((player) => player.isActivePrompt);
    return acting ? nameOf(acting) : null;
};

export const activePlayerOf = (thisPlayer, otherPlayers) =>
    nameOf([thisPlayer, ...otherPlayers].find((player) => player?.isActivePrompt)) ?? null;
