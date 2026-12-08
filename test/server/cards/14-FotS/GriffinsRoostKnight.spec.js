describe("Griffin's Roost Knight", function () {
    describe('when the challenges phase ends without you losing a power challenge', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                player1: { inPlay: [{ card: "Griffin's Roost Knight", kneeling: true }] }
            });
            this.player1.togglePromptedActionWindow('dominance', true);
            this.player1.clickPrompt('Done');
            this.player2.clickPrompt('Done');
            this.player1.triggerAbility(this.griffinsRoostKnight);
        });

        it('stands him', function () {
            expect(this.griffinsRoostKnight.kneeled).toBe(false);
            expect(this.player1).isReadyToTakeAction();
        });
    });
});

describe("Griffin's Roost Knight after you win a power challenge as the defender", function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'challenge',
            player1: { inPlay: ['Tumblestone Knight'] },
            player2: { inPlay: ["Griffin's Roost Knight"] }
        });
        this.player1.togglePromptedActionWindow('dominance', true);
        this.player1.clickPrompt('Power');
        this.player1.clickCard(this.tumblestoneKnight);
        this.player1.clickPrompt('Done');
        this.skipActionWindow();
        this.player2.clickCard(this.griffinsRoostKnight);
        this.player2.clickPrompt('Done');
        this.skipActionWindow();
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');
    });

    it('is offered at the end of the phase', function () {
        expect(this.griffinsRoostKnight.kneeled).toBe(true);
        expect(this.player2).toAllowAbilityTrigger(this.griffinsRoostKnight);

        this.player2.triggerAbility(this.griffinsRoostKnight);

        expect(this.griffinsRoostKnight.kneeled).toBe(false);
        expect(this.player1).isReadyToTakeAction();
    });
});

describe("Griffin's Roost Knight after you lose a power challenge", function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'challenge',
            player1: { inPlay: ['Tumblestone Knight', 'Winterfell Steward'] },
            player2: { inPlay: [{ card: "Griffin's Roost Knight", kneeling: true }] }
        });
        this.player1.togglePromptedActionWindow('dominance', true);
        this.player1.clickPrompt('Power');
        this.player1.clickCard(this.tumblestoneKnight);
        this.player1.clickCard(this.winterfellSteward);
        this.player1.clickPrompt('Done');
        this.skipActionWindow();
        this.player2.clickPrompt("Don't defend");
        this.skipActionWindow();
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');
    });

    it('is not offered at the end of the phase', function () {
        expect(this.player2).not.toAllowAbilityTrigger(this.griffinsRoostKnight);
        expect(this.player1).isReadyToTakeAction();
    });
});
