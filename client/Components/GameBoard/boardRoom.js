// Away from a game the page stays clear of the safe areas, so the settings' previews cannot measure a board's room
const storageKey = (mode) => `boardRoom:${mode}`;
const browserBarsAllowance = 130;

export const rememberBoardRoom = (mode, room) => {
    try {
        if (room.safeArea > 0) {
            localStorage.setItem(storageKey(mode), JSON.stringify(room));
        } else {
            localStorage.removeItem(storageKey(mode));
        }
    } catch {
        return;
    }
};

export const recallBoardRoom = (mode, viewport) => {
    try {
        const { width, height, safeArea } = JSON.parse(localStorage.getItem(storageKey(mode)));
        const near =
            Math.abs(width - viewport.width) <= browserBarsAllowance &&
            Math.abs(height - viewport.height) <= browserBarsAllowance;
        return near && safeArea > 0 ? { width, height, safeArea } : null;
    } catch {
        return null;
    }
};
