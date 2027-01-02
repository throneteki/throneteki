describe('the initiative result in the game state', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'plot',
            player1: { plotDeck: ['A Noble Cause', 'Filler Plot'] },
            player2: { plotDeck: ['Sneak Attack', 'Filler Plot'] }
        });
        this.stateFor = (wrapper) => this.game.getState(wrapper.player.name);
    });

    it('has no result before the plots are revealed', function () {
        expect(this.stateFor(this.player1).initiative).toBeUndefined();
        expect(this.player1).toHavePrompt('Select a plot');
    });

    it('names the winner and each player’s initiative and power, the same for every player', function () {
        this.player1.selectPlot('A Noble Cause');
        this.player2.selectPlot('Sneak Attack');
        this.selectFirstPlayer(this.player2);

        for (const viewer of [this.player1, this.player2]) {
            expect(this.stateFor(viewer).initiative).toEqual({
                round: this.game.round,
                winner: this.player2.player.name,
                values: [
                    { name: this.player1.player.name, initiative: 0, power: 0 },
                    { name: this.player2.player.name, initiative: 11, power: 0 }
                ],
                initiativeTied: false,
                powerTied: false,
                chosenBy: undefined
            });
        }
        expect(this.player2).isReadyToTakeAction();
    });

    it('says when initiative and power were both tied and the winner was chosen at random', function () {
        this.player1.selectPlot('Filler Plot');
        this.player2.selectPlot('Filler Plot');

        const result = this.stateFor(this.player1).initiative;
        expect(result.initiativeTied).toBe(true);
        expect(result.powerTied).toBe(true);
        const winner = [this.player1, this.player2].find(
            (wrapper) => wrapper.player.name === result.winner
        );
        expect(winner).toBeDefined();

        this.selectFirstPlayer(winner);
        expect(winner).isReadyToTakeAction();
    });
});

describe('an initiative tie a player decides, in the game state', function () {
    beforeEach(function () {
        this.start = (player2Cards) => {
            this.setupTest({
                phase: 'plot',
                player1: { plot: 'Filler Plot', inPlay: ['The Moon Door (ChoS)'] },
                player2: { plot: 'Filler Plot', inPlay: player2Cards }
            });
            this.player1.selectPlot('Filler Plot');
            this.player2.selectPlot('Filler Plot');
        };
        this.stateFor = (wrapper) => this.game.getState(wrapper.player.name);
        this.tiedValues = () =>
            [this.player1, this.player2].map(({ player }) => ({
                name: player.name,
                initiative: player.getInitiative(),
                power: player.getTotalPower()
            }));
    });

    it('names who is choosing to every player until they have chosen', function () {
        this.start([]);

        expect(this.player1).toHavePrompt('Choose player to win initiative');
        for (const viewer of [this.player1, this.player2]) {
            expect(this.stateFor(viewer).initiativeTie).toEqual({
                chooser: this.player1.player.name,
                values: this.tiedValues()
            });
            expect(this.stateFor(viewer).initiative).toBeUndefined();
        }

        this.player1.clickPrompt('player2');

        expect(this.stateFor(this.player2).initiativeTie).toBeUndefined();
        expect(this.stateFor(this.player2).initiative).toMatchObject({
            winner: this.player2.player.name,
            chosenBy: this.player1.player.name
        });
        this.selectFirstPlayer(this.player2);
        expect(this.player2).isReadyToTakeAction();
    });

    it('has no chooser yet while the first player picks between two', function () {
        this.start(['The Moon Door (ChoS)']);

        expect(this.player1).toHavePrompt('Choose which player chooses tie winners');
        expect(this.stateFor(this.player2).initiativeTie).toEqual({
            chooser: undefined,
            values: this.tiedValues()
        });

        this.player1.clickPrompt('player2');
        expect(this.stateFor(this.player1).initiativeTie.chooser).toBe(this.player2.player.name);

        this.player2.clickPrompt('player2');
        expect(this.stateFor(this.player1).initiativeTie).toBeUndefined();
        this.selectFirstPlayer(this.player2);
        expect(this.player2).isReadyToTakeAction();
    });

    it('goes back to the usual tie-break when the choice is cancelled', function () {
        this.start([]);
        this.player1.clickPrompt('Cancel');

        const { initiative, initiativeTie } = this.stateFor(this.player1);
        expect(initiativeTie).toBeUndefined();
        expect(initiative).toMatchObject({ initiativeTied: true, chosenBy: undefined });

        const winner = [this.player1, this.player2].find(
            (wrapper) => wrapper.player.name === initiative.winner
        );
        this.selectFirstPlayer(winner);
        expect(winner).isReadyToTakeAction();
    });
    it('compares initiative again without a player who leaves while choosing', function () {
        this.setupTest({
            gameFormat: 'melee',
            phase: 'plot',
            player1: { inPlay: ['The Moon Door (ChoS)'] },
            player2: {},
            player3: {}
        });
        for (const player of [this.player1, this.player2, this.player3]) {
            player.selectPlot('Filler Plot');
        }
        expect(this.player1).toHavePrompt('Choose player to win initiative');

        this.game.leave(this.player1.player.name);
        this.game.continue();

        const { initiative, initiativeTie } = this.stateFor(this.player2);
        expect(initiativeTie).toBeUndefined();
        expect(initiative.values.map((value) => value.name)).toEqual(['player2', 'player3']);
        const [winner, other] =
            initiative.winner === 'player2'
                ? [this.player2, this.player3]
                : [this.player3, this.player2];
        this.selectFirstPlayer(winner);
        winner.selectTitle('Crown Regent');
        other.selectTitle('Master of Ships');
        this.completeMarshalPhase();
        expect(winner).isReadyToTakeAction();
    });
});
