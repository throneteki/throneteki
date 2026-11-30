export const formatTime = (seconds, hours = false) => {
    const whole = Math.max(0, seconds);
    const pad = (value) => String(value).padStart(2, '0');
    const rest = `${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;
    return hours || whole >= 3600 ? `${Math.floor(whole / 3600)}:${rest}` : rest;
};

// A game node still running the previous build sends no startedAt, and its times in seconds
export const isReadable = (clock) => !!clock && clock.startedAt !== undefined;

export const secondsLeft = (milliseconds) => Math.ceil(milliseconds / 1000);
