describe("Tywin's Whisperer", function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'challenge',
            player1: { hand: ["Tywin's Whisperer"] },
            player2: { inPlay: ['Myrcella Baratheon (ATT)'] }
        });
        this.player1.clickPrompt('Done');
        this.unopposedChallenge(this.player2, 'Power', this.myrcellaBaratheon);
        this.player2.triggerAbility(this.myrcellaBaratheon);
        this.player1.triggerAbility(this.tywinsWhisperer);
    });

    it("puts itself into play with a power icon and stealth after a character with printed cost 2 or lower is returned to an opponent's hand", function () {
        expect(this.tywinsWhisperer.location).toBe('play area');
        expect(this.tywinsWhisperer.hasIcon('power')).toBe(true);
        expect(this.tywinsWhisperer.hasKeyword('stealth')).toBe(true);
        expect(this.player2).isReadyToTakeAction();
    });
});

describe("Tywin's Whisperer returned by The First Snow of Winter", function () {
    it('puts itself back into play after being returned at the same time as an opponent character', function () {
        this.setupTest({
            phase: 'plot',
            player1: { plotDeck: ['The First Snow of Winter'], inPlay: ["Tywin's Whisperer"] },
            player2: { inPlay: ['Hedge Knight'] }
        });
        this.player1.selectPlot('The First Snow of Winter');
        this.player2.selectPlot('Filler Plot');
        this.selectFirstPlayer(this.player1);
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');
        this.player1.triggerAbility(this.tywinsWhisperer);

        expect(this.tywinsWhisperer.location).toBe('play area');
        expect(this.tywinsWhisperer.hasIcon('power')).toBe(true);
        expect(this.player1).isReadyToTakeAction();
    });
});

describe("Tywin's Whisperer when it cannot enter play", function () {
    it('is not offered while an opponent with Highgarden Sept has 7 or more cards in hand', function () {
        this.setupTest({
            phase: 'challenge',
            player1: { hand: ["Tywin's Whisperer"] },
            player2: {
                inPlay: ['Myrcella Baratheon (ATT)', 'Highgarden Sept'],
                hand: [
                    'Hedge Knight',
                    'Winterfell Steward',
                    'The Roseroad',
                    'The Kingsroad',
                    'Castle Guard',
                    'Steward at the Wall'
                ]
            }
        });
        this.player1.clickPrompt('Done');
        this.unopposedChallenge(this.player2, 'Power', this.myrcellaBaratheon);
        this.player2.triggerAbility(this.myrcellaBaratheon);

        expect(this.player2Object.hand.length).toBe(7);
        expect(this.player1).not.toAllowAbilityTrigger(this.tywinsWhisperer);
        expect(this.tywinsWhisperer.location).toBe('hand');
        expect(this.player2).isReadyToTakeAction();
    });
});
