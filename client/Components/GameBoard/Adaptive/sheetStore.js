import { useSyncExternalStore } from 'react';

let state = { sheets: {}, piles: [], contentNodes: {}, layouts: {} };
const listeners = new Set();

const change = (next) => {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
};

const pileOrder = [
    'plot deck',
    'revealed plots',
    'agenda',
    'draw deck',
    'discard pile',
    'dead pile',
    'out of game'
];

export const sheetKeyOf = ({ playerName, side }) => playerName ?? `side:${side}`;

const keyShowing = (id) => Object.keys(state.sheets).find((key) => state.sheets[key].id === id);

export const slideTime = 220;

export const defaultLayout = { height: 'full', row: false, columns: null };

export const sheetStore = {
    show(sheet) {
        const previous = state.sheets[sheet.key];
        change({ sheets: { ...state.sheets, [sheet.key]: sheet } });
        if (previous && previous.id !== sheet.id) {
            previous.close();
        }
    },
    update(id, details) {
        const key = keyShowing(id);
        const current = key && state.sheets[key];
        if (current && Object.keys(details).some((name) => current[name] !== details[name])) {
            change({ sheets: { ...state.sheets, [key]: { ...current, ...details } } });
        }
    },
    hide(id) {
        const key = keyShowing(id);
        if (key) {
            const { [key]: gone, ...rest } = state.sheets; // eslint-disable-line no-unused-vars
            change({ sheets: rest });
        }
    },
    setContentNode(key, node) {
        if (node !== (state.contentNodes[key] ?? null)) {
            const { [key]: gone, ...rest } = state.contentNodes; // eslint-disable-line no-unused-vars
            change({ contentNodes: node ? { ...rest, [key]: node } : rest });
        }
    },
    setLayout(key, layout) {
        const current = state.layouts[key] ?? defaultLayout;
        if (Object.keys(layout).some((name) => layout[name] !== current[name])) {
            change({ layouts: { ...state.layouts, [key]: { ...current, ...layout } } });
        }
    },
    register(pile) {
        change({ piles: [...state.piles.filter((entry) => entry.id !== pile.id), pile] });
        return () => {
            if (state.piles.includes(pile)) {
                change({ piles: state.piles.filter((entry) => entry !== pile) });
            }
        };
    }
};

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const useSheetState = () => useSyncExternalStore(subscribe, () => state);

export const pilesOf = (piles, player) =>
    piles
        .filter((pile) => pile.player === player)
        .sort((a, b) => pileOrder.indexOf(a.source) - pileOrder.indexOf(b.source));
