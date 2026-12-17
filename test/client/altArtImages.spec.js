import { cardImageSrc } from '../../client/cardImageSrc';
import { cardHoverStore } from '../../client/Components/Images/cardHoverStore';
import {
    artCardItems,
    failureMessage,
    grantMethod,
    grantStatus,
    MatchLimit,
    matchItems
} from '../../client/Components/AltArts/altArtFormat';

describe('alt art on the client', function () {
    it('should use the small alt art image when a card has one, and the card image otherwise', function () {
        expect(cardImageSrc('01141', 'abc')).toBe('/img/cards/alts/abc-small.png');
        expect(cardImageSrc('01141')).toBe('/img/cards/01141.png');
        expect(cardImageSrc('stark', 'xyz')).toBe('/img/cards/alts/xyz-small.png');
    });

    it('should use the full alt art image for the zoomed card, and the card image without art', function () {
        expect(cardImageSrc('01141', 'abc', { full: true })).toBe('/img/cards/alts/abc-full.png');
        expect(cardImageSrc('01141', undefined, { full: true })).toBe('/img/cards/01141.png');
    });

    it('should use an image address as it is, for previews of arts not saved yet', function () {
        expect(cardImageSrc('01141', 'data:image/png;base64,AAAA')).toBe(
            'data:image/png;base64,AAAA'
        );
        expect(cardImageSrc('01141', '/img/cards/alts/abc-full.png')).toBe(
            '/img/cards/alts/abc-full.png'
        );
        expect(cardImageSrc('01141', 'blob:http://localhost/1f2e', { full: true })).toBe(
            'blob:http://localhost/1f2e'
        );
    });

    it('should show the hover again when only the art changes', function () {
        const owner = {};
        const seen = [];
        cardHoverStore.show(owner, { type: 'mouse', code: '01141' });
        seen.push(cardHoverStore.getState());
        cardHoverStore.show(owner, { type: 'mouse', code: '01141', art: 'abc' });
        seen.push(cardHoverStore.getState());
        cardHoverStore.clear(owner);

        expect(seen.map((state) => state.art)).toEqual([null, 'abc']);
    });

    it('should leave title cards out, and label cards as ThronesDB does', function () {
        const items = artCardItems({
            '01141': {
                code: '01141',
                name: 'Jon Snow',
                label: 'Jon Snow (Core)',
                type: 'character',
                packCode: 'Core'
            },
            '01188': {
                code: '01188',
                name: 'Winter Is Coming',
                label: 'Winter Is Coming',
                type: 'plot',
                packCode: 'Core'
            },
            '01206': {
                code: '01206',
                name: 'Master of Whispers',
                label: 'Master of Whispers',
                type: 'title',
                packCode: 'Core'
            }
        });

        expect(items.map((item) => item.id)).not.toContain('01206');
        expect(items.find((item) => item.id === '01141').label).toBe('Jon Snow (Core)');
        expect(items.find((item) => item.id === '01188').label).toBe('Winter Is Coming');
        expect(items.find((item) => item.id === 'stark')).toEqual(
            expect.objectContaining({ type: 'faction', label: 'House Stark' })
        );
    });

    it('should match what is typed inside the card name only, and show a short list whole', function () {
        const items = artCardItems({
            '01141': {
                code: '01141',
                name: 'Jon Snow',
                label: 'Jon Snow (Core)',
                type: 'character',
                packCode: 'Core'
            },
            '01142': {
                code: '01142',
                name: 'Benjen Stark',
                label: 'Benjen Stark',
                type: 'character',
                packCode: 'Core'
            }
        });

        expect(matchItems(items, '')).toEqual(items);
        expect(matchItems(items, 'N SN').map((item) => item.id)).toEqual(['01141']);
        expect(matchItems(items, 'stark').map((item) => item.id)).toEqual(['01142', 'stark']);
        expect(matchItems(items, 'core')).toEqual([]);
        expect(matchItems(items, 'snow jon')).toEqual([]);
    });

    it('should wait for two letters on a long list, then list at most a page', function () {
        const cards = Object.fromEntries(
            Array.from({ length: MatchLimit + 20 }, (_, index) => {
                const code = String(index).padStart(5, '0');
                return [code, { code, name: `Guard ${index}`, type: 'character', packCode: 'X' }];
            })
        );

        const items = artCardItems(cards);

        expect(matchItems(items, 'g')).toEqual([]);
        expect(matchItems(items, 'guard')).toHaveLength(MatchLimit);
    });

    it('should name the failed action, then give the reason or a nudge to try again', function () {
        expect(
            failureMessage('save the art', { data: { message: 'That card does not exist' } })
        ).toBe('Couldn’t save the art. That card does not exist.');
        expect(failureMessage('send the art', 'Too many requests.')).toBe(
            'Couldn’t send the art. Too many requests.'
        );
        expect(failureMessage('revoke the art', {})).toBe('Couldn’t revoke the art. Try again.');
    });

    it('should name how each grant was sent and where it stands', function () {
        expect(grantMethod({ viaCode: false })).toBe('Direct');
        expect(
            grantMethod({ viaCode: true, codeHint: '4F2K', status: 'redeemed', username: 'a' })
        ).toBe('Code ··4F2K');
        expect(
            grantMethod({ viaCode: true, codeHint: '9XH4', status: 'pending', username: 'a' })
        ).toBe('Code ··9XH4 · locked');
        expect(grantStatus({ status: 'pending', userId: null }).label).toBe('Unused code');
        expect(grantStatus({ status: 'pending', userId: '1' }).label).toBe('Waiting');
        expect(grantStatus({ status: 'revoked' }).tone).toBe('danger');
    });
});
