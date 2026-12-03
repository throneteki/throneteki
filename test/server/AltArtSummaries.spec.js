describe('alt art in card summaries', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'marshal',
            player1: {
                hand: ['Ward (TS)']
            },
            player2: {
                hand: ['Hedge Knight'],
                inPlay: ['House Maester']
            }
        });

        // The lobby sets this when the deck is chosen, before the game starts
        this.player2Object.deck.altArts = {
            [this.houseMaester.cardData.code]: 'maester-art',
            [this.hedgeKnight.cardData.code]: 'hedge-art',
            [this.player2Object.faction.cardData.code]: 'faction-art'
        };

        this.summary = (viewer, card) => {
            const owner = this.game.getState(viewer.name).players[this.player2Object.name];
            const piles = [...Object.values(owner.cardPiles), [owner.faction]];

            return piles.flat().find((summary) => summary?.uuid === card.uuid);
        };
    });

    it("should show the owner's art on face-up cards to every player", function () {
        expect(this.summary(this.player2Object, this.houseMaester).art).toBe('maester-art');
        expect(this.summary(this.player1Object, this.houseMaester).art).toBe('maester-art');
        expect(this.summary(this.player1Object, this.player2Object.faction).art).toBe(
            'faction-art'
        );
        expect(this.player1).isReadyToTakeAction();
    });

    it('should not show the art of a card hidden from the viewer', function () {
        expect(this.summary(this.player2Object, this.hedgeKnight).art).toBe('hedge-art');
        expect(this.summary(this.player1Object, this.hedgeKnight)).toEqual(
            expect.objectContaining({ facedown: true })
        );
        expect(this.summary(this.player1Object, this.hedgeKnight).art).toBeUndefined();
        expect(this.player1).isReadyToTakeAction();
    });

    it("should never send the owner's list of arts", function () {
        const state = JSON.stringify(this.game.getState(this.player1Object.name));

        expect(state).not.toContain('hedge-art');
        expect(state).not.toContain('altArts');
        expect(this.player1).isReadyToTakeAction();
    });

    it("should keep the owner's art when another player takes control of the card", function () {
        this.player1.clickCard(this.ward);
        this.player1.clickCard(this.houseMaester);

        expect(this.houseMaester.controller).toBe(this.player1Object);
        expect(this.houseMaester.getShortSummary().art).toBe('maester-art');
        expect(
            this.game
                .getState(this.player2Object.name)
                .players[
                    this.player1Object.name
                ].cardPiles.cardsInPlay.find((card) => card.uuid === this.houseMaester.uuid).art
        ).toBe('maester-art');
        expect(this.player1).isReadyToTakeAction();
    });

    it('should give no art to a player without any', function () {
        expect(this.ward.getShortSummary().art).toBeUndefined();
        expect(this.player1).isReadyToTakeAction();
    });
});
