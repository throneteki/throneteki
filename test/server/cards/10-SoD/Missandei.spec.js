describe('Missandei', function () {
    describe('when she is discarded from your hand', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                firstPlayer: 'player2',
                player1: {
                    faction: 'targaryen',
                    hand: ['Missandei']
                },
                player2: {
                    inPlay: ["Ser Gregor's Marauders"]
                }
            });

            this.unopposedChallenge(this.player2, 'Intrigue', this.serGregorsMarauders);
        });

        it('puts her into play instead', function () {
            this.player1.triggerAbility(this.missandei);

            expect(this.missandei.location).toBe('play area');
            expect(this.game.getPlainTextLog()).toContain(
                'player1 uses Missandei to put Missandei into play instead of placing it in their discard pile'
            );
            expect(this.player2).isReadyToTakeAction();
        });

        it('can be declined', function () {
            this.player1.clickPrompt('Pass');

            expect(this.missandei.location).toBe('discard pile');
            expect(this.player2).isReadyToTakeAction();
        });
    });

    describe('when she is discarded from your deck', function () {
        beforeEach(function () {
            this.setupTest({
                phase: 'challenge',
                firstPlayer: 'player2',
                player1: {
                    faction: 'targaryen',
                    drawDeck: ['Missandei']
                },
                player2: {
                    inPlay: ["Ser Gregor's Marauders"]
                }
            });

            this.unopposedChallenge(this.player2, 'Military', this.serGregorsMarauders);
        });

        it('puts her into play instead', function () {
            this.player1.triggerAbility(this.missandei);

            expect(this.missandei.location).toBe('play area');
            expect(this.player2).isReadyToTakeAction();
        });
    });
});

describe('Missandei when two copies are discarded at once', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'challenge',
            player1: {
                faction: 'targaryen',
                hand: ['Qotho (HoT)', 'Missandei', 'Missandei']
            }
        });
        [this.firstMissandei, this.secondMissandei] = this.player1.filterCardsByName(
            'Missandei',
            'hand'
        );
        this.player1.clickCard(this.qotho);
        this.player1.clickCard(this.firstMissandei);
        this.player1.clickCard(this.secondMissandei);
        this.player1.clickPrompt('Done');
    });

    it('puts the second into play as a duplicate on the first', function () {
        this.player1.triggerAbility(this.firstMissandei);
        this.player1.triggerAbility(this.secondMissandei);

        const inPlay = [this.firstMissandei, this.secondMissandei].filter(
            (card) => card.location === 'play area'
        );
        expect(inPlay.length).toBe(1);
        expect(inPlay[0].dupes).toContain(
            inPlay[0] === this.firstMissandei ? this.secondMissandei : this.firstMissandei
        );
        expect(this.qotho.location).toBe('play area');
        expect(this.player1).isReadyToTakeAction();
    });
});
