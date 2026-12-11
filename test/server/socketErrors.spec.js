import * as Sentry from '@sentry/node';
import Socket from '../../server/socket.js';

describe('reporting an error from a socket event', function () {
    beforeEach(function () {
        this.events = [];
        Sentry.init({
            dsn: 'https://key@example.com/1',
            transport: () => ({
                send: () => Promise.resolve({}),
                flush: () => Promise.resolve(true)
            }),
            beforeSend: (event) => {
                this.events.push(event);
                return null;
            },
            defaultIntegrations: false
        });

        this.handlers = {};
        const ioSocket = {
            id: 'socket-1',
            request: { user: { username: 'tester' } },
            on: (event, handler) => {
                this.handlers[event] = handler;
            }
        };
        this.socket = new Socket(ioSocket, { configService: { getValue: () => undefined } });
    });

    afterEach(async function () {
        await Sentry.close();
    });

    const failures = {
        'that throws': () => {
            throw new Error('failed');
        },
        'that rejects': () => Promise.reject(new Error('failed'))
    };

    for (const [name, callback] of Object.entries(failures)) {
        it(`names the event but not its arguments for a handler ${name}`, async function () {
            this.socket.registerEvent('joingame', callback);

            this.handlers.joingame('game-1', 'secret');
            await Sentry.flush();

            expect(this.events.length).toBe(1);
            expect(this.events[0].tags.socketEvent).toBe('joingame');
            expect(JSON.stringify(this.events[0])).not.toContain('secret');
        });
    }
});
