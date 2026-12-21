import { inTurn, showSteps } from '../../client/Components/GameBoard/stateSteps.js';
import { stageQueue } from '../../client/Components/GameBoard/useStagedArrivals.js';

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('inTurn', function () {
    it('runs later work after earlier work fails', async function () {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
        const turns = inTurn();
        const ran = [];

        turns.run(() => Promise.reject(new Error('first')));
        turns.run(() => Promise.reject(new Error('second')));
        turns.run(() => ran.push('third'));
        await settled();
        turns.run(() => ran.push('fourth'));
        await settled();

        expect(ran).toEqual(['third', 'fourth']);
        logged.mockRestore();
    });

    it('runs work in the order it arrives, after the work before it finishes', async function () {
        const turns = inTurn();
        const ran = [];
        let finish;

        turns.run(() => new Promise((resolve) => (finish = resolve)).then(() => ran.push('a')));
        turns.run(() => ran.push('b'));
        await settled();
        expect(ran).toEqual([]);

        finish();
        await settled();
        expect(ran).toEqual(['a', 'b']);
    });
});

describe('showSteps', function () {
    beforeEach(function () {
        globalThis.document = {
            hidden: false,
            documentElement: { dataset: {} },
            getAnimations: () => []
        };
        globalThis.requestAnimationFrame = (callback) => setTimeout(callback, 0);
    });

    afterEach(function () {
        delete globalThis.document;
        delete globalThis.requestAnimationFrame;
    });

    it('shows the next step only once the cards waiting to be dealt have been', async function () {
        const queue = { current: ['drawn'] };
        const unstage = stageQueue(queue);
        const shown = [];

        const playing = showSteps(['first', 'second'], {
            show: (state) => shown.push(state),
            current: () => true
        });
        await new Promise((resolve) => setTimeout(resolve, 600));
        expect(shown).toEqual(['first']);

        queue.current = [];
        await playing;
        expect(shown).toEqual(['first', 'second']);
        unstage();
    });
});
