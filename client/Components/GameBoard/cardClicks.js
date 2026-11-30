export const clickDoesSomething = (card, manualMode) =>
    !!(manualMode || card?.selectable || card?.selected || card?.canPlay);

export const clickActsAtOnce = (card, selectFiresOnClick) =>
    !!(card?.canPlay || (card?.selectable && selectFiresOnClick));
