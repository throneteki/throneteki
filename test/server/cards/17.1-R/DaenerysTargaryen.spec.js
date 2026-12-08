describe('Daenerys Targaryen (R)', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'marshal',
            player1: { inPlay: ['Daenerys Targaryen (R)'], drawDeck: ['Drogon (Core)'] }
        });
        this.player1.clickMenu(this.daenerysTargaryen, 'Search deck');
        this.player1.clickCard(this.drogon);
    });

    it('kneels your faction card to put a Dragon from the top 10 cards of your deck into play until the end of the phase', function () {
        expect(this.player1Object.faction.kneeled).toBe(true);
        expect(this.drogon.location).toBe('play area');
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');
        expect(this.drogon.location).toBe('hand');
    });
});

describe('Daenerys Targaryen (R) putting a duplicate into play', function () {
    it('returns the duplicate to hand at the end of the phase and leaves the original in play', function () {
        this.setupTest({
            phase: 'marshal',
            player1: {
                inPlay: ['Daenerys Targaryen (R)', 'Rhaegal (DotE)'],
                drawDeck: ['Rhaegal (DotE)']
            }
        });
        const rhaegal = this.player1.findCardByName('Rhaegal', 'play area');
        const dupe = this.player1.findCardByName('Rhaegal', 'draw deck');
        this.player1.clickMenu(this.daenerysTargaryen, 'Search deck');
        this.player1.clickCard(dupe);

        expect(dupe.location).toBe('duplicate');
        expect(rhaegal.dupes).toContain(dupe);

        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');

        expect(dupe.location).toBe('hand');
        expect(rhaegal.location).toBe('play area');
        expect(rhaegal.dupes).not.toContain(dupe);
        expect(this.player1).isReadyToTakeAction();
    });
});

describe('Daenerys Targaryen (R) putting a Title into play', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'marshal',
            player1: { inPlay: ['Daenerys Targaryen (R)'], drawDeck: ['Khaleesi'] },
            player2: { inPlay: ['Daenerys Targaryen (R)'] }
        });
        this.ownDaenerys = this.player1.findCardByName('Daenerys Targaryen', 'play area');
        this.theirDaenerys = this.player2.findCardByName('Daenerys Targaryen', 'play area');
        this.player1.clickMenu(this.ownDaenerys, 'Search deck');
        this.player1.clickCard(this.khaleesi);
    });

    it('keeps it in play at the end of the phase when it is attached to her', function () {
        this.player1.clickCard(this.ownDaenerys);
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');

        expect(this.khaleesi.parent).toBe(this.ownDaenerys);
        expect(this.khaleesi.location).toBe('play area');
        expect(this.player1).isReadyToTakeAction();
    });

    it("returns it to hand at the end of the phase when it is attached to an opponent's Daenerys", function () {
        this.player1.clickCard(this.theirDaenerys);
        expect(this.khaleesi.parent).toBe(this.theirDaenerys);
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');

        expect(this.khaleesi.location).toBe('hand');
        expect(this.player1).isReadyToTakeAction();
    });
});
