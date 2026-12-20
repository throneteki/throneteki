// Runs the engine in its own Node process: Playwright's module loader cannot load the server's modules
import { EngineGame, startAtMulligan } from './engineGame.js';

let engine;

const operations = {
    start: ({ setup, viewer, mulligan }) => {
        engine = new EngineGame(mulligan ? startAtMulligan(...mulligan) : setup, viewer);
    },
    // A test's step, written as a spec's function: `this` is the spec context
    run: ({ source, args }) => new Function(`return (${source})`)().call(engine.context, ...args),
    first: () => engine.firstState(),
    delta: () => engine.nextDelta(),
    handle: ({ message }) => engine.handle(message)
};

process.on('message', ({ id, op, payload }) => {
    try {
        process.send({ id, result: operations[op](payload) ?? null });
    } catch (error) {
        process.send({ id, error: error.stack });
    }
});
