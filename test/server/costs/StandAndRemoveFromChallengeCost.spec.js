import GameActions from '../../../server/game/GameActions/index.js';
import StandAndRemoveFromChallengeCost from '../../../server/game/costs/StandAndRemoveFromChallengeCost.js';

describe('StandAndRemoveFromChallengeCost', function () {
    beforeEach(function () {
        this.standAllowed = true;
        this.removeAllowed = true;
        vi.spyOn(GameActions, 'standCard').mockImplementation(({ card }) => ({
            name: 'stand',
            card,
            allow: () => this.standAllowed
        }));
        vi.spyOn(GameActions, 'removeFromChallenge').mockImplementation(({ card }) => ({
            name: 'remove',
            card,
            allow: () => this.removeAllowed
        }));
        vi.spyOn(GameActions, 'simultaneously').mockImplementation((actions) => ({ actions }));
        this.card = {};
        this.context = { game: { resolveGameAction: vi.fn() } };
        this.cost = new StandAndRemoveFromChallengeCost();
    });

    afterEach(function () {
        vi.restoreAllMocks();
    });

    it('is eligible when the card can both stand and be removed from the challenge', function () {
        expect(this.cost.isEligible(this.card)).toBe(true);
    });

    it('is not eligible when the card cannot stand', function () {
        this.standAllowed = false;
        expect(this.cost.isEligible(this.card)).toBe(false);
    });

    it('is not eligible when the card cannot be removed from the challenge', function () {
        this.removeAllowed = false;
        expect(this.cost.isEligible(this.card)).toBe(false);
    });

    it('stands the same card and removes it from the challenge together', function () {
        this.cost.pay([this.card], this.context);

        expect(this.context.game.resolveGameAction).toHaveBeenCalledWith({
            actions: [
                expect.objectContaining({ name: 'stand', card: this.card }),
                expect.objectContaining({ name: 'remove', card: this.card })
            ]
        });
    });
});
