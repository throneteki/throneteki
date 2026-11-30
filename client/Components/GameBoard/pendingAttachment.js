const pilesWithCards = ['hand', 'drawDeck', 'discardPile', 'deadPile', 'outOfGamePile', 'shadows'];

export const findPendingAttachment = (cardPiles) => {
    for (const pile of pilesWithCards) {
        const pending = cardPiles?.[pile]?.find((card) => card.beingAttached);
        if (pending) {
            return pending;
        }
    }
};

export const withoutPendingAttachment = (cards) =>
    cards?.some((card) => card.beingAttached) ? cards.filter((card) => !card.beingAttached) : cards;
