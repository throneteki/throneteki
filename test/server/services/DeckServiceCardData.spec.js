import DeckService from '../../../server/services/DeckService.js';
import { deckBuilder } from '../../helpers/cards.js';

const Legality = { name: 'Test', restricted: [], banned: [], pods: [] };

function fakeCardService(cards) {
    return {
        cards,
        getAllCards: async function () {
            return Object.fromEntries(this.cards.map((card) => [card.code, card]));
        },
        getAllPacks: async () => [
            ...new Map(
                deckBuilder.cards.map((card) => [
                    card.packCode,
                    { code: card.packCode, releaseDate: card.releaseDate }
                ])
            ).values()
        ],
        processLegality: async () => Legality
    };
}

describe('DeckService card data', function () {
    const sentinels = deckBuilder.getCard('Sentinels of the Realm');
    const otherFactionGuard = deckBuilder.cards.find(
        (card) =>
            card.type === 'character' &&
            card.traits.includes('Guard') &&
            !card.loyal &&
            card.faction === 'martell'
    );

    function sentinelsDeck() {
        return {
            format: 'joust',
            variant: 'standard',
            faction: { value: 'stark' },
            agenda: sentinels.code,
            bannerCards: [],
            plotCards: [],
            drawCards: [{ cardcode: otherFactionGuard.code, count: 1 }]
        };
    }

    async function validate(deckService) {
        const deck = await deckService.processDeck(sentinelsDeck(), {
            format: 'joust',
            variant: 'standard',
            legality: 'latest'
        });
        return deck.status.extendedStatus;
    }

    describe('when a pack is imported after the service has loaded its cards', function () {
        beforeEach(async function () {
            this.cardService = fakeCardService(
                deckBuilder.cards.filter((card) => card.code !== sentinels.code)
            );
            this.deckService = new DeckService(this.cardService, {});
            await this.deckService.init();

            this.cardService.cards = deckBuilder.cards;
        });

        it("applies the new agenda's deck rules", async function () {
            const status = await validate(this.deckService);

            expect(status).not.toContainEqual(
                expect.stringContaining('Cards not allowed by faction or agenda')
            );
            expect(status).toContain('Must contain 12 or more Guard characters');
        });

        it('tells listeners the card data was reloaded', async function () {
            const listener = vi.fn();
            this.deckService.on('cardDataReloaded', listener);

            await validate(this.deckService);

            expect(listener).toHaveBeenCalledTimes(1);
            expect(this.deckService.cards[sentinels.code]).toBe(sentinels);
        });

        it('only reloads the cards once for codes that do not exist', async function () {
            const getAllCards = vi.spyOn(this.cardService, 'getAllCards');
            const deck = { ...sentinelsDeck(), agenda: '99999' };
            const options = { format: 'joust', variant: 'standard', legality: 'latest' };

            await this.deckService.processDeck(deck, options);
            await this.deckService.processDeck({ ...deck }, options);

            expect(getAllCards).toHaveBeenCalledTimes(1);
        });
    });

    describe('when the first load of the card data fails', function () {
        beforeEach(async function () {
            this.cardService = fakeCardService(deckBuilder.cards);
            this.getAllCards = vi
                .spyOn(this.cardService, 'getAllCards')
                .mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
            this.deckService = new DeckService(this.cardService, {});
            await expect(this.deckService.init()).rejects.toThrow('ECONNREFUSED');
        });

        it('has no card data', function () {
            expect(this.deckService.hasCardData()).toBe(false);
        });

        it('loads the cards when the next deck is processed', async function () {
            const status = await validate(this.deckService);

            expect(this.getAllCards).toHaveBeenCalledTimes(2);
            expect(this.deckService.hasCardData()).toBe(true);
            expect(this.deckService.packs.length).toBeGreaterThan(0);
            expect(status).toContain('Must contain 12 or more Guard characters');
        });
    });

    describe('when a reload of the card data fails', function () {
        beforeEach(async function () {
            this.cardService = fakeCardService(deckBuilder.cards);
            this.deckService = new DeckService(this.cardService, {});
            await this.deckService.init();
            this.cards = this.deckService.cards;
            this.packs = this.deckService.packs;
            vi.spyOn(this.cardService, 'getAllPacks').mockRejectedValueOnce(
                new Error('connect ECONNREFUSED')
            );
        });

        it('keeps the cards it had', async function () {
            await expect(this.deckService.loadCardData()).rejects.toThrow('ECONNREFUSED');

            expect(this.deckService.cards).toBe(this.cards);
            expect(this.deckService.packs).toBe(this.packs);
        });
    });
});
