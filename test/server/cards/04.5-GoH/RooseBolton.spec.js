describe('Roose Bolton', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'challenge',
            player1: { faction: 'stark', inPlay: ['Roose Bolton (GoH)'] },
            player2: { inPlay: ['Hedge Knight', 'Burned Men', 'Winterfell Steward'] }
        });
        this.unopposedChallenge(this.player1, 'Military', this.rooseBolton);
        this.player1.triggerAbility('Roose Bolton');
    });

    it("sacrifices Roose Bolton to kill up to his STR worth of the losing opponent's characters", function () {
        this.player1.clickCard(this.hedgeKnight);
        this.player1.clickCard(this.burnedMen);
        expect(this.player1).not.toBeAbleToSelect(this.winterfellSteward);
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');
        expect(this.rooseBolton.location).not.toBe('play area');
        expect(this.hedgeKnight.location).toBe('dead pile');
        expect(this.burnedMen.location).toBe('dead pile');
        expect(this.winterfellSteward.location).toBe('play area');
    });

    it('uses his STR as he was sacrificed', function () {
        this.setupTest({
            phase: 'challenge',
            player1: {
                faction: 'stark',
                inPlay: [{ card: 'Roose Bolton (GoH)', attachments: ['Ice (Core)'] }]
            },
            player2: { inPlay: ['Hedge Knight', 'Burned Men', 'Tumblestone Knight'] }
        });
        const roose = this.player1.findCardByName('Roose Bolton', 'play area');
        this.unopposedChallenge(this.player1, 'Military', roose);
        this.player1.triggerAbility('Roose Bolton');
        this.player1.clickCard(this.hedgeKnight);
        this.player1.clickCard(this.burnedMen);
        expect(this.player1).toBeAbleToSelect(this.tumblestoneKnight);
    });

    it('uses STR from a lasting effect he had when sacrificed', function () {
        this.setupTest({
            phase: 'challenge',
            player1: { faction: 'stark', inPlay: ['Roose Bolton (GoH)', 'Last Hearth'] },
            player2: { inPlay: ['Burned Men', 'Tumblestone Knight', 'Winterfell Steward'] }
        });
        const roose = this.player1.findCardByName('Roose Bolton', 'play area');
        const burnedMen = this.player2.findCardByName('Burned Men', 'play area');
        const tumblestone = this.player2.findCardByName('Tumblestone Knight', 'play area');
        const steward = this.player2.findCardByName('Winterfell Steward', 'play area');
        this.player1.clickPrompt('Military');
        this.player1.clickCard(roose);
        this.player1.clickPrompt('Done');
        this.player1.clickCard(this.lastHearth);
        this.player1.clickCard(roose);
        this.player2.clickPrompt('Pass');
        this.player1.clickPrompt('Pass');
        this.player2.clickPrompt("Don't defend");
        this.skipActionWindow();
        this.player1.triggerAbility('Roose Bolton');
        this.player1.clickCard(burnedMen);
        this.player1.clickCard(tumblestone);

        expect(this.player1).toBeAbleToSelect(steward);

        this.player1.clickCard(steward);
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');

        expect(roose.location).toBe('discard pile');
        expect(burnedMen.location).toBe('dead pile');
        expect(tumblestone.location).toBe('dead pile');
        expect(steward.location).toBe('dead pile');
        expect(this.player1).isReadyToTakeAction();
    });
});
