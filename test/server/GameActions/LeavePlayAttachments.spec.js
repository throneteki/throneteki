describe('Attachments when their parent leaves play', function () {
    it('returns an attachment to its owner when only its parent leaves play', function () {
        this.setupTest({
            phase: 'plot',
            player1: {
                plotDeck: ['Marched to the Wall'],
                inPlay: ['Hedge Knight']
            },
            player2: {
                inPlay: [
                    {
                        card: 'Winterfell Steward',
                        attachments: [{ card: 'Secret Pact', owner: 'player1' }]
                    }
                ]
            }
        });
        this.player1.selectPlot('Marched to the Wall');
        this.player2.selectPlot('Filler Plot');
        this.selectFirstPlayer(this.player1);
        this.player1.clickCard(this.hedgeKnight);
        this.player2.clickCard(this.winterfellSteward);

        expect(this.winterfellSteward.location).toBe('discard pile');
        expect(this.secretPact.location).toBe('hand');
        expect(this.player1.player.hand).toContain(this.secretPact);
        expect(this.player1).isReadyToTakeAction();
    });

    it("discards an opponent's attachment discarded at the same time as its parent", function () {
        this.setupTest({
            phase: 'plot',
            player1: {
                plotDeck: ['The Doom of Valyria'],
                usedPlots: ['A Noble Cause', 'Sneak Attack', 'Trading with the Pentoshi'],
                inPlay: ['Hedge Knight']
            },
            player2: {
                inPlay: [
                    {
                        card: 'Winterfell Steward',
                        attachments: [{ card: 'Secret Pact', owner: 'player1' }]
                    }
                ]
            }
        });
        this.player1.selectPlot('The Doom of Valyria');
        this.player2.selectPlot('Filler Plot');
        this.selectFirstPlayer(this.player1);
        this.player1.clickPrompt('Done');

        expect(this.winterfellSteward.location).toBe('discard pile');
        expect(this.secretPact.location).toBe('discard pile');
        expect(this.player1).isReadyToTakeAction();
    });
});
