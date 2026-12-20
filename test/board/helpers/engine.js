import { fork } from 'child_process';
import path from 'path';

const host = path.join(import.meta.dirname, 'engineHost.js');

export class Engine {
    constructor() {
        const env = { ...process.env };
        delete env.NODE_OPTIONS;
        this.child = fork(host, [], {
            env,
            execArgv: [],
            stdio: ['ignore', 'inherit', 'inherit', 'ipc']
        });
        this.waiting = new Map();
        this.next = 0;
        this.child.on('exit', (code, signal) =>
            this.failAll(new Error(`The engine process exited (${signal ?? code})`))
        );
        this.child.on('error', (error) => this.failAll(error));
        this.child.on('message', ({ id, result, error }) => {
            const { resolve, reject } = this.waiting.get(id);
            this.waiting.delete(id);
            if (error) {
                reject(new Error(error));
            } else {
                resolve(result);
            }
        });
    }

    failAll(error) {
        for (const { reject } of this.waiting.values()) {
            reject(error);
        }
        this.waiting.clear();
    }

    call(op, payload) {
        const id = this.next++;
        return new Promise((resolve, reject) => {
            this.waiting.set(id, { resolve, reject });
            this.child.send({ id, op, payload });
        });
    }

    start(options) {
        return this.call('start', options);
    }

    // Runs `step` with the spec context as `this` (this.player1, this.game, cards by name) and returns what it returns
    run(step, ...args) {
        return this.call('run', { source: step.toString(), args });
    }

    firstState() {
        return this.call('first');
    }

    nextDelta() {
        return this.call('delta');
    }

    handle(message) {
        return this.call('handle', { message });
    }

    stop() {
        this.child.kill();
    }
}
