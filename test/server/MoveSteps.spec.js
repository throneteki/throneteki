import { EventEmitter } from 'events';
import GameServer from '../../server/gamenode/gameserver.js';
import { patchGameState } from '../../shared/gameStateDiff.js';
import { watchMoves } from '../../shared/moveSteps.js';

describe('steps for cards that move twice before a state is sent', function () {
    beforeEach(function () {
        this.setupTest({
            phase: 'plot',
            player1: {
                inPlay: ['Dirk', 'Tumblestone Knight'],
                drawDeck: ['Winterfell Steward', 'Hedge Knight']
            },
            player2: { plotDeck: ['Marched to the Wall'] }
        });

        this.server = Object.assign(Object.create(GameServer.prototype), {
            games: { [this.game.id]: this.game },
            sentStates: new WeakMap(),
            moveSteps: new WeakMap([
                [this.game, watchMoves(this.game, () => ['player1', 'player2'])]
            ]),
            handledMessages: new WeakMap(),
            pendingProblemReports: new WeakMap()
        });

        this.connect = (wrapper) => {
            const sent = [];
            wrapper.player.socket = {
                user: { username: wrapper.player.name },
                send: (message, payload) => sent.push({ message, payload })
            };
            return sent;
        };
        this.sent1 = this.connect(this.player1);
        this.sent2 = this.connect(this.player2);
        this.server.sendGameState(this.game);

        this.pileOf = (state, uuid) =>
            Object.entries(state.players.player1.cardPiles).find(([, cards]) =>
                cards.some((card) => card.uuid === uuid)
            )?.[0];
    });

    describe('when a character is discarded from play and then placed in the dead pile', function () {
        beforeEach(function () {
            this.player1.selectPlot('Filler Plot');
            this.player2.selectPlot('Marched to the Wall');
            this.selectFirstPlayer(this.player1);
            this.server.sendGameState(this.game);
            this.board1 = this.sent1
                .slice(1)
                .reduce(
                    (state, { payload }) => patchGameState(state, payload),
                    structuredClone(this.sent1[0].payload)
                );

            this.player1.clickCard(this.tumblestoneKnight);
            this.server.sendGameState(this.game);
            this.delta = this.sent1.at(-1).payload;
        });

        it('sends the board with the character in the discard pile as a step', function () {
            expect(this.tumblestoneKnight.location).toBe('dead pile');
            expect(this.delta.steps).toHaveLength(1);

            const { steps, ...rest } = this.delta;
            const step = patchGameState(structuredClone(this.board1), steps[0]);
            expect(this.pileOf(step, this.tumblestoneKnight.uuid)).toBe('discardPile');

            const final = patchGameState(step, rest);
            expect(this.pileOf(final, this.tumblestoneKnight.uuid)).toBe('deadPile');
            expect(this.player1).isReadyToTakeAction();
        });

        it('sends the step to the opponent too', function () {
            expect(this.sent2.at(-1).payload.steps).toHaveLength(1);
        });
    });

    describe('when a step is kept', function () {
        beforeEach(function () {
            this.player1.selectPlot('Filler Plot');
            this.player2.selectPlot('Marched to the Wall');
            this.selectFirstPlayer(this.player1);
            this.server.sendGameState(this.game);
            this.player1.clickCard(this.tumblestoneKnight);
        });

        it('counts the player’s messages as handled only from the final board', function () {
            const board = this.sent1
                .slice(1)
                .reduce(
                    (state, { payload }) => patchGameState(state, payload),
                    structuredClone(this.sent1[0].payload)
                );
            this.server.handledMessages.set(this.player1.player.socket, 5);
            this.server.sendGameState(this.game);

            const { steps, ...rest } = this.sent1.at(-1).payload;
            const step = patchGameState(structuredClone(board), steps[0]);
            expect(step.handledMessages).toBe(0);
            expect(patchGameState(step, rest).handledMessages).toBe(5);
            expect(this.player1).isReadyToTakeAction();
        });

        it('does not send the step to a player already sent the board after it', function () {
            this.server.sendGameState(this.game, 'player1');
            this.server.sendGameState(this.game);

            expect(this.sent1.at(-1).payload.steps).toBeUndefined();
            expect(this.sent2.at(-1).payload.steps).toHaveLength(1);
            expect(this.player1).isReadyToTakeAction();
        });
    });

    it('sends no steps for cards that move once', function () {
        this.player1.selectPlot('Filler Plot');
        this.player2.selectPlot('Filler Plot');
        this.selectFirstPlayer(this.player1);
        this.server.sendGameState(this.game);

        expect(this.player1.player.hand).toHaveLength(2);
        expect(this.sent1.at(-1).payload.steps).toBeUndefined();
        expect(this.sent2.at(-1).payload.steps).toBeUndefined();
        expect(this.player1).isReadyToTakeAction();
    });
});

describe('watching moves', function () {
    beforeEach(function () {
        this.game = new EventEmitter();
        this.game.getState = () => ({ seen: true });
        this.steps = watchMoves(this.game, () => ['player1']);
        this.card = { uuid: 'card', location: 'hand' };
        this.move = (location) => {
            this.game.emit('cardMoving', this.card, location);
            this.card.location = location;
        };
    });

    it('keeps no step for a card that moves twice out of sight', function () {
        this.move('draw deck');
        this.move('hand');

        expect(this.steps.take()).toEqual([]);
    });

    it('keeps a step for a card that went somewhere everyone sees', function () {
        this.move('play area');
        this.move('discard pile');

        expect(this.steps.take()).toEqual([{ player1: { seen: true } }]);
    });

    it('starts again once the steps are taken', function () {
        this.move('play area');
        this.steps.take();
        this.move('discard pile');

        expect(this.steps.take()).toEqual([]);
    });
});
