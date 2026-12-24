describe('claim in a solo game', function () {
    function soloSetup(context, player1, gameOptions = {}) {
        context.setupTest({ phase: 'challenge', numOfPlayers: 1, gameOptions, player1 });
    }

    function soloChallenge(context, challengeType, attacker) {
        context.player1.clickPrompt(challengeType);
        context.player1.clickCard(attacker);
        context.player1.clickPrompt('Done');
        context.skipActionWindow();
        context.skipActionWindow();
    }

    for (const [challengeType, attacker] of [
        ['Military', 'Tumblestone Knight'],
        ['Intrigue', 'House Maester'],
        ['Power', 'House Maester']
    ]) {
        it(`applies ${challengeType.toLowerCase()} claim against the placeholder player`, function () {
            soloSetup(this, { inPlay: [attacker], hand: ['Nightmares'] });
            const card = this.player1.findCardByName(attacker);
            soloChallenge(this, challengeType, card);

            expect(this.game.getPlainTextLog()).toContain(
                `${challengeType.toLowerCase()} claim is applied.`
            );
            expect(card.location).toBe('play area');
            expect(this.nightmares.location).toBe('hand');
            expect(this.player1Object.faction.power).toBe(1);
            expect(this.player1).isReadyToTakeAction();
        });
    }

    it('allows reactions to claim being applied', function () {
        soloSetup(this, {
            agenda: 'Trading With Qohor',
            inPlay: [{ card: 'Hedge Knight', attachments: ['Little Bird (Core)'] }],
            drawDeck: ["Syrio's Training"]
        });
        soloChallenge(this, 'Intrigue', this.hedgeKnight);

        this.player1.triggerAbility('Trading With Qohor');
        this.player1.clickCard(this.littleBird);
        this.player1.clickCard(this.syriosTraining);
        this.player1.clickCard(this.hedgeKnight);

        expect(this.littleBird.location).toBe('discard pile');
        expect(this.hedgeKnight.attachments).toContain(this.syriosTraining);
        expect(this.player1).isReadyToTakeAction();
    });

    it('lets the winner skip claim when manual mode is on', function () {
        soloSetup(this, { inPlay: ['Tumblestone Knight'] }, { manualMode: true });
        soloChallenge(this, 'Military', this.tumblestoneKnight);

        this.player1.clickPrompt('Continue');

        expect(this.game.getPlainTextLog()).not.toContain('claim is applied.');
        expect(this.player1).isReadyToTakeAction();
    });
});
