import { flipRemaining, motionOff } from '../../flip';

const restAtStep = 200;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

const afterMotion = async () => {
    await nextFrame();
    await nextFrame();
    await new Promise((resolve) => setTimeout(resolve, flipRemaining(document) + restAtStep));
};

// Each step is shown until its cards come to rest, so a card that moved twice stops on the way
export const showSteps = async (states, { show, current }) => {
    for (const state of states) {
        if (!motionOff()) {
            show(state);
            await afterMotion();
            if (!current()) {
                return false;
            }
        }
    }
    return true;
};

export const playSteps = async (state, delta, { patch, show, current }) => {
    const { steps = [], ...rest } = delta;
    const states = [];
    let last = state;
    for (const step of steps) {
        last = patch(last, step);
        states.push(last);
    }
    return (await showSteps(states, { show, current })) ? patch(last, rest) : null;
};

// Runs work in the order it arrives, waiting for any steps still playing
export const inTurn = () => {
    let playing = null;
    let round = 0;
    return {
        run: (work) => {
            if (!playing) {
                const started = work(round);
                if (started?.then) {
                    const run = started.finally(() => playing === run && (playing = null));
                    playing = run;
                }
                return;
            }
            const at = round;
            const run = playing.then(() => at === round && work(round));
            playing = run;
            run.finally(() => playing === run && (playing = null));
        },
        current: (at) => at === round,
        reset: () => {
            round++;
            playing = null;
        }
    };
};
