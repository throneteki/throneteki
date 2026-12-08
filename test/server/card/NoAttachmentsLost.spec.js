describe('a character that loses all keywords', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'plot',
            player1: {
                gold: 5,
                hand: ['The Seven-Pointed Star'],
                inPlay: ['Milkwater Crossing (WAID)', 'Wildling Horde']
            }
        });
        this.player1.clickPrompt('Pass');
        this.player1.selectPlot('Filler Plot');
        this.player2.selectPlot('Filler Plot');
        this.selectFirstPlayer(this.player1);
        this.player1.clickPrompt('Pass');
    });

    it('cannot take attachments while it keeps no attachments', function () {
        this.player1.clickPrompt('Pass');

        expect(this.player1.actionUnavailableReason(this.theSevenPointedStar)).toBeDefined();
        expect(this.player1).isReadyToTakeAction();
    });

    it('can take attachments once it has lost no attachments', function () {
        this.player1.triggerAbility(this.milkwaterCrossing);
        this.player1.clickCard(this.theSevenPointedStar);
        this.player1.clickCard(this.wildlingHorde);

        expect(this.wildlingHorde.attachments).toContain(this.theSevenPointedStar);
        expect(this.player1).isReadyToTakeAction();
    });
});
