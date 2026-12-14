describe('per phase limits at the end of a phase', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'marshal',
            player1: {
                hand: ['Venomous Blade'],
                inPlay: [
                    'Wyman Manderly (R)',
                    'Edric Dayne (Core)',
                    'Tumblestone Knight',
                    'Hedge Knight'
                ],
                gold: 3
            }
        });
        this.player1.clickCard(this.venomousBlade);
        this.player1.clickCard(this.edricDayne);
        this.player1.triggerAbility(this.venomousBlade);
        this.player1.clickCard(this.tumblestoneKnight);
        this.completeMarshalPhase();
        this.player1.triggerAbility(this.wymanManderly);
    });

    it('do not count a use at the end of a phase against the next phase', function () {
        expect(this.tumblestoneKnight.location).toBe('dead pile');
        expect(this.player1Object.hand).toHaveLength(1);

        this.player1.clickCard(this.wymanManderly);
        this.player1.clickCard(this.hedgeKnight);
        this.player1.triggerAbility(this.wymanManderly);

        expect(this.game.currentPhase).toBe('challenge');
        expect(this.hedgeKnight.location).toBe('dead pile');
        expect(this.player1Object.hand).toHaveLength(2);
        expect(this.player1).isReadyToTakeAction();
    });
});

describe('per phase maximums at the end of a phase', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'marshal',
            player1: {
                hand: [
                    '"The Last of the Giants"',
                    '"The Last of the Giants"',
                    'Zollo the Fat',
                    'Lem Lemoncloak',
                    '"The Dornishman\'s Wife" (R)',
                    '"The Dornishman\'s Wife" (R)'
                ],
                gold: 6
            }
        });
        [this.wife1, this.wife2] = this.player1Object.hand.filter(
            (card) => card.name === '"The Dornishman\'s Wife"'
        );
        const [giants1, giants2] = this.player1Object.hand.filter(
            (card) => card.name === '"The Last of the Giants"'
        );
        this.player1.clickCard(giants1);
        this.player1.clickCard(this.zolloTheFat);
        this.player1.clickCard(giants2);
        this.player1.clickCard(this.lemLemoncloak);
        this.completeMarshalPhase();
    });

    it('do not count a use at the end of a phase', function () {
        this.player1.clickPrompt('player1 - "The Last of the Giants": Zollo the Fat');
        this.player1.triggerAbility(this.wife1);
        this.player1.triggerAbility(this.wife2);

        expect(this.zolloTheFat.location).toBe('dead pile');
        expect(this.lemLemoncloak.location).toBe('dead pile');
        expect(this.wife1.location).toBe('discard pile');
        expect(this.wife2.location).toBe('discard pile');
        expect(this.player1Object.gold).toBe(4);
        expect(this.player1).isReadyToTakeAction();
    });
});
