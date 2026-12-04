import { useSyncExternalStore } from 'react';

const empty = { owner: null, type: null, code: null, notes: null, art: null, overDialogs: false };

let state = empty;
let suppressed = false;
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener());

const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const cardHoverStore = {
    getState: () => state,
    suppress: (value) => {
        suppressed = value;
        if (value && state !== empty) {
            state = empty;
            emit();
        }
    },
    show: (owner, { type, code, notes, art = null, overDialogs = false }) => {
        if (
            suppressed ||
            (state.owner === owner &&
                state.type === type &&
                state.code === code &&
                state.notes === notes &&
                state.art === art &&
                state.overDialogs === overDialogs)
        ) {
            return;
        }
        state = { owner, type, code, notes, art, overDialogs };
        emit();
    },
    clear: (owner) => {
        if (state === empty || (owner && state.owner !== owner)) {
            return;
        }
        state = empty;
        emit();
    }
};

export const useCardHover = (selector = (current) => current) =>
    useSyncExternalStore(subscribe, () => selector(state));
