describe('Littlefinger (AHaH)', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'challenge',
            player1: { inPlay: ['Littlefinger (AHaH)'], hand: ['Hedge Knight'] },
            player2: { hand: ['The Roseroad'], power: 3 }
        });
        this.unopposedChallenge(this.player1, 'Power', this.littlefinger);
        this.player1.triggerAbility('Littlefinger');
        this.player1.clickCard(this.hedgeKnight);
        this.player2.clickCard(this.theRoseroad);
    });

    it('moves 1 power from a card in play to itself if no opponent revealed a card of the same type', function () {
        this.player1.clickCard(this.player2Object.faction);
        expect(this.littlefinger.power).toBe(1);
    });
});

describe('Littlefinger (AHaH) when a player has no card in hand or shadows', function () {
    it('cannot be used when you have none', function () {
        this.setupTest({
            phase: 'challenge',
            player1: { inPlay: ['Littlefinger (AHaH)'] },
            player2: { hand: ['The Roseroad'], power: 3 }
        });
        this.unopposedChallenge(this.player1, 'Power', this.littlefinger);

        expect(this.player1).not.toAllowAbilityTrigger(this.littlefinger);
        expect(this.player1).isReadyToTakeAction();
    });

    it('cannot be used when an opponent has none', function () {
        this.setupTest({
            phase: 'challenge',
            player1: { inPlay: ['Littlefinger (AHaH)'], hand: ['Hedge Knight'] },
            player2: { power: 3 }
        });
        this.unopposedChallenge(this.player1, 'Power', this.littlefinger);

        expect(this.player1).not.toAllowAbilityTrigger(this.littlefinger);
        expect(this.player1).isReadyToTakeAction();
    });

    it('can be used when the only card is in shadows', function () {
        this.setupTest({
            phase: 'challenge',
            player1: { inPlay: ['Littlefinger (AHaH)'], hand: ['Hedge Knight'] },
            player2: { shadows: ['Ser Gerris Drinkwater'], power: 3 }
        });
        this.unopposedChallenge(this.player1, 'Power', this.littlefinger);

        expect(this.player1).toAllowAbilityTrigger(this.littlefinger);

        this.player1.triggerAbility('Littlefinger');
        this.player1.clickCard(this.hedgeKnight);
        this.player2.clickCard(this.serGerrisDrinkwater);

        expect(this.littlefinger.power).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });
});
