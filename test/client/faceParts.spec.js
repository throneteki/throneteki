import { faceParts } from '../../client/Components/Images/faceParts.js';

describe('faceParts', function () {
    const loading = {
        ready: false,
        failed: false,
        turnedSlow: false,
        knownSlow: false,
        covered: false,
        cardback: false
    };

    it('shows the skeleton while an image loads', function () {
        expect(faceParts(loading)).toMatchObject({ slow: false, skeleton: true });
    });

    it('fades to the preview over the skeleton when an image turns slow', function () {
        expect(faceParts({ ...loading, turnedSlow: true, knownSlow: true })).toMatchObject({
            slow: true,
            fades: true,
            skeleton: true
        });
    });

    it('shows the preview at once, with no skeleton, for an image known to be slow', function () {
        expect(faceParts({ ...loading, knownSlow: true })).toMatchObject({
            slow: true,
            fades: false,
            skeleton: false
        });
    });

    it('does not bring the skeleton back when an image known to be slow then fails', function () {
        expect(faceParts({ ...loading, knownSlow: true, failed: true })).toMatchObject({
            skeleton: false
        });
    });

    it('drops the skeleton once a failed image has faded to its preview', function () {
        expect(faceParts({ ...loading, failed: true, covered: true }).skeleton).toBe(false);
    });
});
