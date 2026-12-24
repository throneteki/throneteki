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
                player1: {
                    inPlay: ['Mace Tyrell (TSoW)', 'Ranging Party', 'House Dayne Knight']
                },
                player2: { inPlay: ['Tumblestone Knight'] }
            });
            this.player1.clickPrompt('Military');
            this.player1.clickCard(this.rangingParty);
            this.player1.clickCard(this.houseDayneKnight);
            this.player1.clickPrompt('Done');
            this.skipActionWindow();
            this.player2.clickCard(this.tumblestoneKnight);
            this.player2.clickPrompt('Done');
            this.player1.clickMenu(this.maceTyrell, 'Stand and remove Army');
        });

        it('pays both costs with the one character chosen, then asks for the target', function () {
            expect(this.player1).toBeAbleToSelect(this.rangingParty);
            expect(this.player1).not.toBeAbleToSelect(this.houseDayneKnight);
            expect(this.player1).not.toBeAbleToSelect(this.maceTyrell);
            expect(this.player1).not.toBeAbleToSelect(this.tumblestoneKnight);

            this.player1.clickCard(this.rangingParty);

            expect(this.player1).not.toBeAbleToSelect(this.rangingParty);
            expect(this.player1).not.toBeAbleToSelect(this.maceTyrell);
            expect(this.player1).toBeAbleToSelect(this.houseDayneKnight);
            expect(this.player1).toBeAbleToSelect(this.tumblestoneKnight);

            this.player1.clickCard(this.tumblestoneKnight);

            expect(this.rangingParty.kneeled).toBe(false);
            expect(this.rangingParty.isParticipating()).toBe(false);
            expect(this.tumblestoneKnight.kneeled).toBe(false);
            expect(this.tumblestoneKnight.isParticipating()).toBe(false);
            expect(this.houseDayneKnight.kneeled).toBe(true);
            expect(this.houseDayneKnight.isParticipating()).toBe(true);
            expect(this.maceTyrell.kneeled).toBe(false);
            expect(this.player2).isReadyToTakeAction();
        });

        it('logs the Army character and the target', function () {
            this.player1.clickCard(this.rangingParty);
            this.player1.clickCard(this.tumblestoneKnight);

            expect(this.game.getPlainTextLog()).toContain(
                'player1 uses Mace Tyrell, stands and removes Ranging Party from the challenge to stand and remove Tumblestone Knight from the challenge'
            );
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('when no other participating character could be chosen', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                player1: { inPlay: ['Mace Tyrell (TSoW)', 'Ranging Party'] },
                player2: { inPlay: ['Ser Davos Seaworth (TTWDFL)'] }
            });
            this.player1.clickPrompt('Military');
            this.player1.clickCard(this.rangingParty);
            this.player1.clickPrompt('Done');
            this.skipActionWindow();
        });

        it('cannot be used when the Army is the only participating character', function () {
            this.player2.clickPrompt("Don't defend");

            expect(this.player1.actionUnavailableReason(this.maceTyrell)).toBe('cost');
            expect(this.rangingParty.kneeled).toBe(true);
            expect(this.rangingParty.isParticipating()).toBe(true);
            expect(this.player1).isReadyToTakeAction();
        });

        it('cannot be used when every other participating character costs more than the Army', function () {
            this.player2.clickCard(this.serDavosSeaworth);
            this.player2.clickPrompt('Done');

            expect(this.player1.actionUnavailableReason(this.maceTyrell)).toBe('cost');
            expect(this.rangingParty.kneeled).toBe(true);
            expect(this.rangingParty.isParticipating()).toBe(true);
            expect(this.serDavosSeaworth.isParticipating()).toBe(true);
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
