describe('putting two copies of a unique card into play at the same time', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'challenge',
            player1: {
                faction: 'targaryen',
                hand: ['Qotho (HoT)', 'Missandei', 'Missandei']
            }
        });
        this.copies = this.player1.filterCardsByName('Missandei', 'hand');
        this.player1.clickCard(this.qotho);
        this.player1.clickCard(this.copies[0]);
        this.player1.clickCard(this.copies[1]);
        this.player1.clickPrompt('Done');
        this.player1.triggerAbility(this.copies[0]);
        this.player1.triggerAbility(this.copies[1]);
    });

    it('places the copy that enters second as a duplicate', function () {
        const [inPlay, duplicate] =
            this.copies[0].location === 'play area'
                ? this.copies
                : [this.copies[1], this.copies[0]];

        expect(inPlay.location).toBe('play area');
        expect(inPlay.dupes).toContain(duplicate);
        expect(duplicate.location).toBe('duplicate');
        expect(this.player1).isReadyToTakeAction();
    });
});
