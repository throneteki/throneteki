export const faceParts = ({ ready, failed, turnedSlow, knownSlow, covered, cardback }) => {
    const slow = !ready && !failed && (turnedSlow || knownSlow) && !cardback;
    const fadesIn = failed || turnedSlow;
    // A preview shown at once has nothing to fade over, so an error after it does not bring the skeleton back
    const hidden = covered || (knownSlow && !turnedSlow);
    // Once covered the fade must stop, or the preview fades in again from nothing when its card moves in the DOM
    return {
        slow,
        fades: fadesIn && !covered,
        skeleton: !ready && (fadesIn ? !hidden : !slow)
    };
};
