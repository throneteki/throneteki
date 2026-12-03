import { canManage, canSend, parseArt, readExpiry } from '../../../server/api/altArts.js';

describe('alt art requests', function () {
    const valid = {
        cardCode: '01141',
        sourceUrl: 'https://example.com/jon.png',
        name: '  Winter Tour  ',
        artist: 'A. Painter',
        forText: 'Winter Tour 2025'
    };

    it('reads a complete art', function () {
        expect(parseArt(valid)).toEqual({
            art: {
                cardCode: '01141',
                sourceUrl: 'https://example.com/jon.png',
                name: 'Winter Tour',
                artist: 'A. Painter',
                forEventId: null,
                forText: 'Winter Tour 2025'
            }
        });
    });

    it('prefers an event over free text for what the art is for', function () {
        expect(parseArt({ ...valid, forEventId: '12' }).art).toEqual(
            expect.objectContaining({ forEventId: '12', forText: null })
        );
        expect(parseArt({ ...valid, forEventId: 'x' }).error).toMatch(/event/);
    });

    it('needs a card, an image URL, a name and what it is for', function () {
        expect(parseArt({ ...valid, cardCode: '' }).error).toMatch(/card/);
        expect(parseArt({ ...valid, sourceUrl: 'ftp://example.com/a.png' }).error).toMatch(/URL/);
        expect(parseArt({ ...valid, name: ' ' }).error).toMatch(/name/);
        expect(parseArt({ ...valid, forText: '' }).error).toMatch(/for/);
        expect(parseArt({ ...valid, artist: 'x'.repeat(61) }).error).toMatch(/artist/);
    });

    it('reads an expiry only when it is in the future', function () {
        const now = new Date('2026-12-03T00:00:00Z');

        expect(readExpiry('', now)).toEqual({ expiresAt: null });
        expect(readExpiry('2026-12-31T00:00:00.000Z', now)).toEqual({
            expiresAt: new Date('2026-12-31T00:00:00.000Z')
        });
        expect(readExpiry('2026-12-01T00:00:00.000Z', now).error).toMatch(/future/);
        expect(readExpiry('soon', now).error).toMatch(/valid/);
    });

    it('lets managers do everything, and senders only send', function () {
        const manager = { permissions: { canManageAltArts: true } };
        const sender = { permissions: { canSendAltArts: true } };
        const player = { permissions: {} };

        expect([canManage(manager), canSend(manager)]).toEqual([true, true]);
        expect([canManage(sender), canSend(sender)]).toEqual([false, true]);
        expect([canManage(player), canSend(player)]).toEqual([false, false]);
        expect([canManage(undefined), canSend(undefined)]).toEqual([false, false]);
    });
});
