import Clock from '../../server/game/Clock.js';

describe('Clock', function () {
    beforeEach(function () {
        vi.useFakeTimers();
        this.onExpired = vi.fn();
        this.build = (options = {}) =>
            new Clock({ minutes: 1, delaySeconds: 5, onExpired: this.onExpired, ...options });
        this.clock = this.build();
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    it('does not run before it is enabled, then runs if it is already active', function () {
        this.clock.setActive(true);
        vi.advanceTimersByTime(20000);
        expect(this.clock.getState()).toMatchObject({
            active: false,
            startedAt: null,
            timeLeft: 60000
        });

        this.clock.enable();
        vi.advanceTimersByTime(6000);
        this.clock.setActive(false);
        expect(this.clock.getState().timeLeft).toBe(59000);
    });

    it('charges exactly the time used past the delay, however short each turn is', function () {
        this.clock.enable();
        for (const turn of [5400, 5600]) {
            for (let count = 0; count < 20; count++) {
                this.clock.setActive(true);
                vi.advanceTimersByTime(turn);
                this.clock.setActive(false);
            }
        }
        expect(this.clock.getState().timeLeft).toBe(60000 - 8000 - 12000);
    });

    it('only starts the delay again when it becomes active', function () {
        this.clock.enable();
        this.clock.setActive(true);
        vi.advanceTimersByTime(3000);
        this.clock.setActive(true);
        vi.advanceTimersByTime(4000);
        this.clock.setActive(false);
        expect(this.clock.getState().timeLeft).toBe(58000);

        this.clock.setActive(true);
        expect(this.clock.getState().delayLeft).toBe(5000);
    });

    it('keeps the delay and time left through a pause', function () {
        this.clock.enable();
        this.clock.setActive(true);
        vi.advanceTimersByTime(3000);
        this.clock.setPaused(true);
        vi.advanceTimersByTime(600000);
        expect(this.clock.getState()).toMatchObject({
            active: true,
            paused: true,
            startedAt: null,
            delayLeft: 2000,
            timeLeft: 60000
        });

        this.clock.setPaused(false);
        vi.advanceTimersByTime(3000);
        this.clock.setActive(false);
        expect(this.clock.getState().timeLeft).toBe(59000);
        expect(this.onExpired).not.toHaveBeenCalled();
    });

    it('runs for whoever the turn passed to during a pause', function () {
        const other = this.build();
        for (const clock of [this.clock, other]) {
            clock.enable();
        }
        this.clock.setActive(true);
        for (const clock of [this.clock, other]) {
            clock.setPaused(true);
        }
        this.clock.setActive(false);
        other.setActive(true);
        for (const clock of [this.clock, other]) {
            clock.setPaused(false);
        }

        expect(this.clock.getState().startedAt).toBeNull();
        expect(other.getState().startedAt).toBe(Date.now());
    });

    it('expires once, when the delay and time are used up and not before', function () {
        this.clock.enable();
        this.clock.setActive(true);
        vi.advanceTimersByTime(64999);
        expect(this.onExpired).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(this.onExpired).toHaveBeenCalledTimes(1);
        expect(this.clock.getState()).toMatchObject({
            active: false,
            startedAt: null,
            timeLeft: 0
        });

        this.clock.enable();
        this.clock.setActive(false);
        this.clock.setActive(true);
        vi.advanceTimersByTime(600000);
        expect(this.onExpired).toHaveBeenCalledTimes(1);
    });

    it('never expires from its state being read', function () {
        this.clock.enable();
        this.clock.setActive(true);
        vi.setSystemTime(Date.now() + 600000);
        this.clock.getState();
        expect(this.onExpired).not.toHaveBeenCalled();
    });

    it('stops for good when disabled while running', function () {
        this.clock.enable();
        this.clock.setActive(true);
        vi.advanceTimersByTime(10000);
        this.clock.disable();
        vi.advanceTimersByTime(600000);
        expect(this.onExpired).not.toHaveBeenCalled();
        expect(this.clock.getState()).toMatchObject({
            active: false,
            startedAt: null,
            timeLeft: 55000
        });
        expect(vi.getTimerCount()).toBe(0);
    });

    it('cannot be enabled again once disabled', function () {
        this.clock.setActive(true);
        this.clock.disable();
        this.clock.enable();
        vi.advanceTimersByTime(600000);

        expect(this.onExpired).not.toHaveBeenCalled();
        expect(this.clock.getState()).toMatchObject({
            active: false,
            startedAt: null,
            timeLeft: 60000
        });
    });

    it('is not paused once disabled', function () {
        this.clock.enable();
        this.clock.setPaused(true);
        this.clock.disable();
        expect(this.clock.getState().paused).toBe(false);

        this.clock.setPaused(true);
        expect(this.clock.getState().paused).toBe(false);
    });

    it('says whether time was added', function () {
        expect(this.clock.addSeconds(60)).toBe(true);
        this.clock.disable();
        expect(this.clock.addSeconds(60)).toBe(false);
        expect(this.clock.getState().timeLeft).toBe(120000);
    });

    it('expires later when time is added while it runs', function () {
        this.clock.enable();
        this.clock.setActive(true);
        vi.advanceTimersByTime(30000);
        this.clock.addSeconds(60);
        vi.advanceTimersByTime(94999);
        expect(this.onExpired).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(this.onExpired).toHaveBeenCalledTimes(1);
    });

    it('waits out a time longer than a timeout can be', function () {
        const days = 30;
        const clock = this.build({ minutes: days * 24 * 60, delaySeconds: 0 });
        clock.enable();
        clock.setActive(true);
        vi.advanceTimersByTime(days * 24 * 3600 * 1000 - 1);
        expect(this.onExpired).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(this.onExpired).toHaveBeenCalledTimes(1);
    });
});
