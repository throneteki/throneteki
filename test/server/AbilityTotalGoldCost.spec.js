describe('Abilities with more than one gold cost', function () {
    function setup(player1) {
        this.setupTest({
            phase: 'marshal',
            player1: { faction: 'tyrell', hand: ['Growing Influence'], gold: 1, ...player1 },
            player2: {
                inPlay: ['Magister Illyrio (Core)', { card: 'Tumblestone Knight', kneeling: true }],
                gold: 2
            }
        });
    }

    it('cannot be used when the gold costs together exceed the gold pool', function () {
        setup.call(this, {});
        this.player1.clickPrompt('Done');
        this.player2.clickCard(this.magisterIllyrio);
        this.player2.clickCard(this.tumblestoneKnight);

        expect(this.player1).not.toAllowAbilityTrigger(this.growingInfluence);
        expect(this.tumblestoneKnight.kneeled).toBe(false);
        expect(this.player2).isReadyToTakeAction();
    });

    it('counts a reduced play cost towards the total', function () {
        setup.call(this, { agenda: 'Fealty' });
        this.player1.clickCard(this.fealty);
        this.player1.clickPrompt('Done');
        this.player2.clickCard(this.magisterIllyrio);
        this.player2.clickCard(this.tumblestoneKnight);

        const player2Gold = this.player2Object.gold;
        expect(this.player1).toAllowAbilityTrigger(this.growingInfluence);
        this.player1.triggerAbility(this.growingInfluence);

        expect(this.player1Object.gold).toBe(0);
        expect(this.player2Object.gold).toBe(player2Gold + 1);
        expect(this.tumblestoneKnight.kneeled).toBe(true);
        expect(this.player2).isReadyToTakeAction();
    });
});
