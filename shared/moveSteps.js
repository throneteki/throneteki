import { diffGameState, snapshotGameState } from './gameStateDiff.js';

const shown = [
    'play area',
    'active plot',
    'revealed plots',
    'discard pile',
    'dead pile',
    'out of game'
];

// A card that moves again before the state is sent would skip its first stop, so the board in between is kept as a
// step for each viewer. Only moves everyone sees start a chain, so a step never tells of hidden cards.
export const watchMoves = (game, viewers) => {
    let moved = new Set();
    let steps = [];
    let kept = 0;
    game.on('cardMoving', (card, location) => {
        if (card.location === location) {
            return;
        }
        if (moved.has(card.uuid)) {
            kept++;
            steps.push(
                Object.fromEntries(
                    viewers().map((name) => {
                        const state = game.getState(name);
                        delete state.messages;
                        return [name, snapshotGameState(state)];
                    })
                )
            );
            moved = new Set();
        }
        if (shown.includes(card.location) || shown.includes(location)) {
            moved.add(card.uuid);
        }
    });

    return {
        kept: () => kept,
        take: () => {
            const taken = steps;
            steps = [];
            moved = new Set();
            return taken;
        }
    };
};

export const deltaWithSteps = (previous, steps, next) => {
    const deltas = [];
    let last = previous;
    for (const step of steps) {
        const delta = step && diffGameState(last, step);
        if (delta) {
            deltas.push(delta);
            last = step;
        }
    }
    const delta = diffGameState(last, next) ?? {};
    return deltas.length > 0 ? { ...delta, steps: deltas } : delta;
};
