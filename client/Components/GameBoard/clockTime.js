// hours: shown even when there are none, so a clock that starts with them keeps its width
export const formatTime = (seconds, hours = false) => {
    const whole = Math.max(0, seconds);
    const pad = (value) => String(value).padStart(2, '0');
    const rest = `${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;
    return hours || whole >= 3600 ? `${Math.floor(whole / 3600)}:${rest}` : rest;
};

// Rounded up, so a clock reads 00:00 only once it has run out
export const secondsLeft = (milliseconds) => Math.ceil(milliseconds / 1000);
