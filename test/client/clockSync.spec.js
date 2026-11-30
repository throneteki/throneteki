import {
    addClockSample,
    dropClockSamples,
    resetClockSync,
    serverNow
} from '../../client/clockSync.js';
import { clockAt } from '../../shared/clock.js';

describe('clockSync', function () {
    const serverStart = new Date('2026-01-01T12:00:00Z').getTime();

    beforeEach(function () {
        vi.useFakeTimers();
        resetClockSync();
        // A device this far ahead of the server, at this time by the server's clock. there and back: how long the
        // ping takes each way.
        this.device = (ahead, serverTime) => vi.setSystemTime(serverTime + ahead);
        this.ping = (ahead, serverTime, there, back) => {
            addClockSample({
                sent: serverTime - there + ahead,
                received: serverTime + back + ahead,
                serverTime
            });
            this.device(ahead, serverTime + back);
        };
    });

    afterEach(function () {
        resetClockSync();
        vi.useRealTimers();
    });

    it("uses the device's clock until a ping is answered", function () {
        this.device(0, serverStart);
        expect(serverNow()).toBe(serverStart);
    });

    it('shows the same time left on devices whose clocks are minutes apart', function () {
        const clock = { startedAt: serverStart, timeLeft: 600000, delayLeft: 5000 };
        const shown = [-180000, 0, 240000].map((ahead) => {
            resetClockSync();
            this.ping(ahead, serverStart + 10000, 40, 40);
            this.device(ahead, serverStart + 65000);
            return clockAt(clock, serverNow()).timeLeft;
        });
        expect(shown).toEqual([540000, 540000, 540000]);
    });

    it('goes by the quickest ping', function () {
        this.ping(20000, serverStart, 30, 30);
        this.ping(20000, serverStart + 5000, 50, 900);
        this.device(20000, serverStart + 6000);
        expect(serverNow()).toBe(serverStart + 6000);
    });

    it("starts again when the device's clock is changed", function () {
        this.ping(20000, serverStart, 10, 10);
        this.ping(-60000, serverStart + 5000, 100, 100);
        this.device(-60000, serverStart + 6000);
        expect(serverNow()).toBe(serverStart + 6000);
    });

    it('keeps its estimate through a reconnection until a ping is answered', function () {
        this.ping(180000, serverStart, 10, 10);
        dropClockSamples();
        this.device(180000, serverStart + 1000);
        expect(serverNow()).toBe(serverStart + 1000);

        // Slower than the ping before the reconnection, and near enough to it not to look like a changed clock
        this.ping(179900, serverStart + 5000, 200, 200);
        this.device(179900, serverStart + 6000);
        expect(serverNow()).toBe(serverStart + 6000);
    });

    it('ignores an answer without a time, or one the clock was set back during', function () {
        this.device(0, serverStart);
        addClockSample({ sent: serverStart, received: serverStart + 50, serverTime: undefined });
        addClockSample({ sent: serverStart, received: serverStart - 50, serverTime: 1 });
        expect(serverNow()).toBe(serverStart);
    });
});
