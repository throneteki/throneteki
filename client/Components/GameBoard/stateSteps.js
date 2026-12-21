import { flipRemaining, motionOff } from '../../flip';
import { stagedWaiting } from './useStagedArrivals';

const restAtStep = 200;
const stagedCheck = 50;
// A step that never comes to rest still gives way to the next, so the board cannot stall
const longestStep = 5000;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

const afterMotion = async () => {
    await nextFrame();
    await nextFrame();
    const until = performance.now() + longestStep;
    while (performance.now() < until) {
        const left = Math.max(flipRemaining(document), stagedWaiting() ? stagedCheck : 0);
        if (left === 0) {
            break;
        }
        await wait(Math.min(left, until - performance.now()));
    }
    await wait(restAtStep);
};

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

export const inTurn = () => {
    let playing = null;
    let round = 0;
    // A failure is logged rather than passed on, so that one bad state cannot stop every state after it
    const follow = (work) => {
        const run = Promise.resolve(work)
            .catch((error) => console.error(error))
            .finally(() => playing === run && (playing = null));
        playing = run;
    };
    return {
        run: (work) => {
            if (!playing) {
                const started = work(round);
                if (started?.then) {
                    follow(started);
                }
                return;
            }
            const at = round;
            follow(playing.then(() => at === round && work(round)));
        },
        current: (at) => at === round,
        reset: () => {
            round++;
            playing = null;
        }
    };
};
