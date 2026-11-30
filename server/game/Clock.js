import { clockAt } from '../../shared/clock.js';

// Node fires a longer timeout at once, so a longer wait is done in parts
const maxTimeout = 2 ** 31 - 1;

class Clock {
    constructor({ minutes, delaySeconds = 0, onExpired }) {
        this.delay = (Number(delaySeconds) || 0) * 1000;
        this.delayLeft = this.delay;
        this.timeLeft = (Number(minutes) || 0) * 60 * 1000;
        this.onExpired = onExpired;
        this.enabled = false;
        this.active = false;
        this.paused = false;
        this.ended = false;
        this.startedAt = null;
    }

    enable() {
        this.change(() => {
            this.enabled = !this.ended;
        });
    }

    /**
     * Stops the clock for good: setup can still finish, enabling the clocks, after the game or a
     * player is out.
     */
    disable() {
        this.change(() => {
            this.enabled = false;
            this.paused = false;
            this.ended = true;
        });
    }

    setActive(active) {
        if (active === this.active) {
            return;
        }

        this.change(() => {
            this.active = active;
            if (active) {
                this.delayLeft = this.delay;
            }
        });
    }

    setPaused(paused) {
        this.change(() => {
            this.paused = paused && !this.ended;
        });
    }

    addSeconds(seconds) {
        if (this.ended) {
            return false;
        }

        this.change(() => {
            this.timeLeft = Math.max(0, this.timeLeft + seconds * 1000);
        });
        return true;
    }

    change(apply) {
        clearTimeout(this.timeout);
        const now = Date.now();
        Object.assign(this, clockAt(this, now));
        apply();
        this.startedAt = this.enabled && this.active && !this.paused ? now : null;

        if (this.enabled && this.timeLeft === 0) {
            this.wait(0);
        } else if (this.startedAt !== null) {
            this.wait(this.delayLeft + this.timeLeft);
        }
    }

    wait(time) {
        this.timeout = setTimeout(() => this.checkExpired(), Math.min(time, maxTimeout));
    }

    checkExpired() {
        // A timeout can fire slightly early, and a long one is only part of the wait
        if (clockAt(this, Date.now()).timeLeft > 0) {
            this.change(() => {});
            return;
        }

        this.disable();
        this.onExpired();
    }

    getState() {
        return {
            active: this.enabled && this.active,
            paused: this.paused,
            startedAt: this.startedAt,
            timeLeft: this.timeLeft,
            delayLeft: this.delayLeft
        };
    }
}

export default Clock;
