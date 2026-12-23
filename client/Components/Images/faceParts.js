export const faceParts = ({ ready, failed, turnedSlow, knownSlow, covered, cardback }) => {
    const slow = !ready && !failed && (turnedSlow || knownSlow) && !cardback;
    const fades = failed || turnedSlow;
    // A preview shown at once has nothing to fade over, so an error after it does not bring the skeleton back
    const hidden = covered || (knownSlow && !turnedSlow);
    return { slow, fades, skeleton: !ready && (fades ? !hidden : !slow) };
};
