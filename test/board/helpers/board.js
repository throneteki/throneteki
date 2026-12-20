import { Engine } from './engine.js';

const settled = 2500;

// The dev page's board (/play?mock=2), fed by a real engine game. The page's own clicks go to the engine too.
//   start: a setupTest setup, or { mulligan: [faction, cards] } for a new game at "Keep Starting Hand?"
//   before: a step run in the engine before the board opens, written as a spec's function
//   load: runs the board's opening (show it the first state) instead of the board doing so itself, for tracing it
export const openBoard = async (page, start, { viewer = 'player1', before, load } = {}) => {
    const engine = new Engine();
    page.on('close', () => engine.stop());
    await engine.start(
        start.mulligan ? { mulligan: start.mulligan, viewer } : { setup: start, viewer }
    );
    if (before) {
        await engine.run(before);
    }

    let failed;
    await page.exposeFunction('__engine', (message) =>
        engine.handle(message).catch((error) => {
            failed ??= error;
            throw error;
        })
    );
    const check = () => {
        if (failed) {
            throw failed;
        }
    };
    await page.goto('/play?mock=2&panel=0');
    await page.waitForFunction(() => window.mockBoard);
    await page.waitForTimeout(500);

    const first = await engine.firstState();
    const show = () =>
        page.evaluate(([state, name]) => window.mockBoard.load(state, name), [first, viewer]);
    if (load) {
        await load(show);
    } else {
        await show();
        await page.waitForTimeout(settled);
    }

    return {
        engine,
        run: (step, ...args) => engine.run(step, ...args),
        // Sends what changed since the last state, after the test acted in the engine
        sync: async () => {
            const delta = await engine.nextDelta();
            await page.evaluate((change) => window.mockBoard.patch(change), delta);
        },
        settle: async (ms = settled) => {
            await page.waitForTimeout(ms);
            check();
        }
    };
};

export const cardOnBoard = (page, uuid) =>
    page.locator(`[data-flip="${uuid}"]:not([data-flip-copy])`).first();
