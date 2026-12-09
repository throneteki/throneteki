describe('The Pointy End', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'plot',
            player1: {
                plotDeck: ['The Pointy End (FH)'],
                inPlay: [
                    { card: 'Robb Stark (Core)', dupes: 1, power: 3 },
                    {
                        card: 'Hedge Knight',
                        power: 3,
                        attachments: ['Noble Lineage', 'Little Bird (Core)']
                    }
                ]
            },
            player2: { inPlay: ['Tumblestone Knight'] }
        });
        [this.dupe] = this.robbStark.dupes;
        [this.lineage, this.bird] = this.hedgeKnight.attachments;
        this.player1.selectPlot('The Pointy End');
        this.player2.selectPlot('Filler Plot');
        this.selectFirstPlayer(this.player1);
    });

    it('discards each duplicate and power from a character with fewer than 2 attachments', function () {
        this.player1.clickCard(this.robbStark);
        expect(this.dupe.location).toBe('discard pile');
        expect(this.robbStark.power).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });

    it('discards each attachment from a character with 2 or more attachments', function () {
        this.player1.clickCard(this.hedgeKnight);
        this.player1.clickPrompt('Done');
        expect(this.lineage.location).toBe('discard pile');
        expect(this.bird.location).toBe('discard pile');
        expect(this.hedgeKnight.power).toBe(3);
        expect(this.player1).isReadyToTakeAction();
    });

    it('lets you choose any character, including one with no attachments, duplicates or power', function () {
        expect(this.player1).toBeAbleToSelect(this.robbStark);
        expect(this.player1).toBeAbleToSelect(this.hedgeKnight);
        expect(this.player1).toBeAbleToSelect(this.tumblestoneKnight);
        expect(this.player1).not.toBeAbleToSelect(this.lineage);

        this.player1.clickCard(this.tumblestoneKnight);

        expect(this.tumblestoneKnight.location).toBe('play area');
        expect(this.robbStark.power).toBe(3);
        expect(this.hedgeKnight.attachments).toHaveLength(2);
        expect(this.player1).isReadyToTakeAction();
    });
});

describe('The Pointy End against a character immune to plot effects', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'plot',
            player1: { plotDeck: ['The Pointy End (FH)'] },
            player2: {
                inPlay: [
                    'Maester Luwin',
                    { card: 'Bran Stark (Core)', power: 2, attachments: ['Little Bird (Core)'] }
                ]
            }
        });
        [this.bird] = this.branStark.attachments;
        this.player1.selectPlot('The Pointy End');
        this.player2.selectPlot('Filler Plot');
        this.selectFirstPlayer(this.player1);
    });

    it('can still choose it, and discards its power', function () {
        expect(this.player1).toBeAbleToSelect(this.branStark);

        this.player1.clickCard(this.branStark);

        expect(this.branStark.power).toBe(0);
        expect(this.bird.location).toBe('play area');
        expect(this.player1).isReadyToTakeAction();
    });
});
