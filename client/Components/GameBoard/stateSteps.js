import { flipRemaining, motionOff } from '../../flip';

const restAtStep = 200;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

const afterMotion = async () => {
    await nextFrame();
    await nextFrame();
    await new Promise((resolve) => setTimeout(resolve, flipRemaining(document) + restAtStep));
};

// Each step the server kept is shown until its cards come to rest, so a card that moved twice stops on the way
export const playSteps = async (state, delta, { patch, show, current }) => {
    const { steps = [], ...rest } = delta;
    let shown = state;
    for (const step of steps) {
        shown = patch(shown, step);
        if (!motionOff()) {
            show(shown);
            await afterMotion();
            if (!current()) {
                return null;
            }
        }
    }
    return patch(shown, rest);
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
