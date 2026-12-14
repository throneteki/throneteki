describe('cancelling a cost prompt', function () {
    describe('part way through choosing cost cards', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                player1: {
                    inPlay: [
                        'Fields of the Reach',
                        'Rose Garden',
                        'Highgarden Treasury',
                        'Margaery Tyrell (Core)'
                    ]
                },
                player2: { power: 3 }
            });
            this.unopposedChallenge(this.player1, 'Power', this.margaeryTyrell);
            this.player1.triggerAbility(this.fieldsOfTheReach);
        });

        it('offers Cancel once a card is selected, and cancelling pays nothing', function () {
            expect(this.player1).not.toHavePromptButton('Cancel');

            this.player1.clickCard(this.fieldsOfTheReach);
            this.player1.clickCard(this.roseGarden);

            expect(this.player1).toHavePromptButton('Cancel');

            this.player1.clickPrompt('Cancel');

            expect(this.fieldsOfTheReach.kneeled).toBe(false);
            expect(this.roseGarden.kneeled).toBe(false);
            expect(this.highgardenTreasury.kneeled).toBe(false);
            expect(this.player2Object.faction.power).toBe(2);
            expect(this.player1).isReadyToTakeAction();
        });
    });

    describe('when choosing X', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                player1: {
                    faction: 'targaryen',
                    gold: 2,
                    hand: ['Gifts for the Widow (R)'],
                    inPlay: ['House Maester'],
                    drawDeck: ['Noble Lineage']
                }
            });
            this.player1.clickCard(this.giftsForTheWidow);
        });

        it('cancels the event without paying anything', function () {
            expect(this.player1).toHavePrompt('Select value of X');

            this.player1.clickPrompt('Cancel');

            expect(this.giftsForTheWidow.location).toBe('hand');
            expect(this.player1Object.gold).toBe(2);
            expect(this.player1Object.faction.kneeled).toBe(false);
            expect(this.player1).isReadyToTakeAction();
        });

        it('still accepts a value', function () {
            this.player1.selectValue('1');

            expect(this.player1Object.gold).toBe(1);

            this.player1.clickCard(this.nobleLineage);
            this.player1.clickCard(this.houseMaester);

            expect(this.houseMaester.attachments).toContain(this.nobleLineage);
            expect(this.player1).isReadyToTakeAction();
        });
    });
});
