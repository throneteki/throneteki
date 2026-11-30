// What is left of a clock, which uses up its delay, then its time. All in milliseconds; startedAt is the server's
// time, or null while the clock is stopped.
export const clockAt = ({ startedAt, timeLeft, delayLeft }, now) => {
    const passed = startedAt === null ? 0 : Math.max(0, now - startedAt);
    return {
        delayLeft: Math.max(0, delayLeft - passed),
        timeLeft: Math.max(0, timeLeft - Math.max(0, passed - delayLeft))
    };
};
