import {
    canAddAccounts,
    canManage,
    parseArt,
    readList,
    readPaging,
    readSearch
} from '../../../server/api/altArts.js';
import { readExpiry, readSendOptions } from '../../../shared/altArts.js';

describe('alt art requests', function () {
    const valid = {
        cardCode: '01141',
        description: '  Painted for the winter tour  ',
        artist: 'A. Painter',
        occasionText: 'Winter Tour 2025'
    };

    it('reads a complete art', function () {
        expect(parseArt(valid)).toEqual({
            art: {
                cardCode: '01141',
                description: 'Painted for the winter tour',
                artist: 'A. Painter',
                occasionEventId: null,
                occasionText: 'Winter Tour 2025'
            }
        });
    });

    it('prefers an event over free text for the occasion', function () {
        expect(parseArt({ ...valid, occasionEventId: '12' }).art).toEqual(
            expect.objectContaining({ occasionEventId: '12', occasionText: null })
        );
        expect(parseArt({ ...valid, occasionEventId: 'x' }).error).toMatch(/event/);
    });

    it('needs a card and an occasion', function () {
        expect(parseArt({ ...valid, cardCode: '' }).error).toMatch(/card/);
        expect(parseArt({ ...valid, occasionText: '' }).error).toMatch(/occasion/);
        expect(parseArt({ ...valid, artist: 'x'.repeat(61) }).error).toMatch(/artist/);
    });

    it('leaves the description optional, up to 140 characters', function () {
        expect(parseArt({ ...valid, description: ' ' }).art.description).toBeNull();
        expect(parseArt({ ...valid, description: 'x'.repeat(140) }).art.description).toHaveLength(
            140
        );
        expect(parseArt({ ...valid, description: 'x'.repeat(141) }).error).toMatch(/description/);
    });

    it('reads a list of allowed values, and treats none or all of them as no filter', function () {
        const allowed = ['draft', 'active', 'retired'];

        expect(readList('draft,active,draft', allowed)).toEqual(['draft', 'active']);
        expect(readList('draft,bogus', allowed)).toEqual(['draft']);
        expect(readList('bogus', allowed)).toBeUndefined();
        expect(readList('retired,draft,active', allowed)).toBeUndefined();
        expect(readList(['draft'], allowed)).toBeUndefined();
    });

    it('reads a search as trimmed text of at most 30 characters', function () {
        expect(readSearch('  jon ')).toBe('jon');
        expect(readSearch('   ')).toBeUndefined();
        expect(readSearch(['jon'])).toBeUndefined();
        expect(readSearch('x'.repeat(40))).toHaveLength(30);
    });

    it('reads a page and a page size of at most 50, with 10 by default', function () {
        expect(readPaging({})).toEqual({ page: 1, pageSize: 10, limit: 10, offset: 0 });
        expect(readPaging({ page: '3', pageSize: '25' })).toEqual({
            page: 3,
            pageSize: 25,
            limit: 25,
            offset: 50
        });
        expect(readPaging({ page: '-2', pageSize: '500' })).toEqual({
            page: 1,
            pageSize: 50,
            limit: 50,
            offset: 0
        });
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

    it('lets alt art managers do everything, adding to accounts only with user management too', function () {
        const manager = { permissions: { canManageAltArts: true } };
        const userManager = { permissions: { canManageAltArts: true, canManageUsers: true } };
        const usersOnly = { permissions: { canManageUsers: true } };
        const player = { permissions: {} };

        expect([canManage(manager), canAddAccounts(manager)]).toEqual([true, false]);
        expect([canManage(userManager), canAddAccounts(userManager)]).toEqual([true, true]);
        expect([canManage(usersOnly), canAddAccounts(usersOnly)]).toEqual([false, false]);
        expect([canManage(player), canAddAccounts(player)]).toEqual([false, false]);
        expect([canManage(undefined), canAddAccounts(undefined)]).toEqual([false, false]);
    });

    it('reads the send options, leaving each one optional', function () {
        expect(readSendOptions({ note: ' Top 8 ', message: ' Thank you ' })).toEqual({
            options: { expiresAt: null, note: 'Top 8', message: 'Thank you' }
        });
        expect(readSendOptions({})).toEqual({
            options: { expiresAt: null, note: null, message: null }
        });
        expect(readSendOptions({ message: 'x'.repeat(500) }).options.message).toHaveLength(500);
        expect(readSendOptions({ message: 'x'.repeat(501) }).error).toMatch(/message/);
        expect(readSendOptions({ note: 'x'.repeat(201) }).error).toMatch(/admin note/);
        expect(readSendOptions({ expiresAt: 'soon' }).error).toMatch(/valid/);
    });
});
