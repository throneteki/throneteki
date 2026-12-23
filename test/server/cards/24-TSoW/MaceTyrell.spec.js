describe('Mace Tyrell (TSoW)', function () {
    describe('during a challenge with a participating Army', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                player1: { inPlay: ['Mace Tyrell (TSoW)', 'Ranging Party'] },
                player2: { inPlay: ['Tumblestone Knight'] }
            });
            this.player1.clickPrompt('Military');
            this.player1.clickCard(this.rangingParty);
            this.player1.clickPrompt('Done');
            this.skipActionWindow();
            this.player2.clickCard(this.tumblestoneKnight);
            this.player2.clickPrompt('Done');
            this.player1.clickMenu(this.maceTyrell, 'Stand and remove Army');
            this.player1.clickCard(this.rangingParty);
            this.player1.clickCard(this.tumblestoneKnight);
        });

        it('stands and removes it from the challenge to stand and remove a cheaper participating character', function () {
            expect(this.rangingParty.kneeled).toBe(false);
            expect(this.rangingParty.isParticipating()).toBe(false);
            expect(this.tumblestoneKnight.kneeled).toBe(false);
            expect(this.tumblestoneKnight.isParticipating()).toBe(false);
        });
    });

    describe('when choosing the Army character to stand and remove', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                player1: { inPlay: ['Mace Tyrell (TSoW)', 'Ranging Party'] },
                player2: { inPlay: ['Tumblestone Knight'] }
            });
            this.player1.clickPrompt('Military');
            this.player1.clickCard(this.rangingParty);
            this.player1.clickPrompt('Done');
            this.skipActionWindow();
            this.player2.clickCard(this.tumblestoneKnight);
            this.player2.clickPrompt('Done');
            this.player1.clickMenu(this.maceTyrell, 'Stand and remove Army');
        });

        it('pays both costs with the one character chosen, then asks for the target', function () {
            expect(this.player1).toBeAbleToSelect(this.rangingParty);
            expect(this.player1).not.toBeAbleToSelect(this.maceTyrell);
            expect(this.player1).not.toBeAbleToSelect(this.tumblestoneKnight);

            this.player1.clickCard(this.rangingParty);

            expect(this.player1).not.toBeAbleToSelect(this.rangingParty);
            expect(this.player1).not.toBeAbleToSelect(this.maceTyrell);
            expect(this.player1).toBeAbleToSelect(this.tumblestoneKnight);

            this.player1.clickCard(this.tumblestoneKnight);

            expect(this.rangingParty.kneeled).toBe(false);
            expect(this.rangingParty.isParticipating()).toBe(false);
            expect(this.tumblestoneKnight.kneeled).toBe(false);
            expect(this.tumblestoneKnight.isParticipating()).toBe(false);
            expect(this.maceTyrell.kneeled).toBe(false);
            expect(this.player2).isReadyToTakeAction();
        });
    });
});
