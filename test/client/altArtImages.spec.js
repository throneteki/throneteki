import { cardImageSrc } from '../../client/cardImageSrc';
import { cardHoverStore } from '../../client/Components/Images/cardHoverStore';
import {
    artCardItems,
    CardMatchLimit,
    grantMethod,
    grantStatus,
    matchCardItems
} from '../../client/Components/Vault/vaultFormat';

describe('alt art on the client', function () {
    it('should use the alt art image when a card has one, and the card image otherwise', function () {
        expect(cardImageSrc('01141', 'abc')).toBe('/img/alt-arts/abc.png');
        expect(cardImageSrc('01141')).toBe('/img/cards/01141.png');
        expect(cardImageSrc('stark', 'xyz')).toBe('/img/alt-arts/xyz.png');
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

    it('should leave title cards out of the cards an art can be made for', function () {
        const items = artCardItems(
            {
                '01141': { code: '01141', name: 'Jon Snow', type: 'character', packCode: 'Core' },
                '01206': {
                    code: '01206',
                    name: 'Master of Whispers',
                    type: 'title',
                    packCode: 'Core'
                }
            },
            [{ code: 'Core', name: 'Core Set' }]
        );

        expect(items.map((item) => item.id)).toContain('01141');
        expect(items.map((item) => item.id)).not.toContain('01206');
        expect(items.find((item) => item.id === '01141').label).toBe('Jon Snow (Core Set)');
        expect(items.find((item) => item.id === 'stark').type).toBe('faction');
    });

    it('should match cards on every word typed, and only after two letters', function () {
        const items = artCardItems(
            {
                '01141': { code: '01141', name: 'Jon Snow', type: 'character', packCode: 'Core' },
                '01142': {
                    code: '01142',
                    name: 'Benjen Stark',
                    type: 'character',
                    packCode: 'Core'
                }
            },
            [{ code: 'Core', name: 'Core Set' }]
        );

        expect(matchCardItems(items, 'j')).toEqual([]);
        expect(matchCardItems(items, 'snow core').map((item) => item.id)).toEqual(['01141']);
        expect(matchCardItems(items, 'STARK').map((item) => item.id)).toEqual(['01142', 'stark']);
    });

    it('should list at most a page of matching cards', function () {
        const cards = Object.fromEntries(
            Array.from({ length: CardMatchLimit + 20 }, (_, index) => {
                const code = String(index).padStart(5, '0');
                return [code, { code, name: `Guard ${index}`, type: 'character', packCode: 'X' }];
            })
        );

        expect(matchCardItems(artCardItems(cards, []), 'guard')).toHaveLength(CardMatchLimit);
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
