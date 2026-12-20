import { addSetupTest, attachFlow } from '../../helpers/integrationhelper.js';
import { deckBuilder } from '../../helpers/cards.js';
import { diffGameState, snapshotGameState } from '../../../shared/gameStateDiff.js';

// Real users, as a game node has: the harness otherwise drops their names, and the board then sees a spectator
const users = [{ username: 'player1' }, { username: 'player2' }, { username: 'player3' }];

// A real game whose states reach the board as a game node sends them. It is built by the card specs' setupTest, or by
// a function given the test context.
export class EngineGame {
    constructor(setup, viewer = 'player1') {
        this.context = {};
        if (typeof setup === 'function') {
            setup(this.context);
        } else {
            addSetupTest(this.context, { users });
            this.context.setupTest(setup);
        }
        this.viewer = viewer;
        this.sent = null;
    }

    get game() {
        return this.context.game;
    }

    stateFor(name = this.viewer) {
        const board = this.game.getState(name);
        delete board.messages;
        return {
            ...snapshotGameState(board),
            messages: snapshotGameState(this.game.gameChat.getMessagesForClient())
        };
    }

    firstState() {
        this.sent = this.stateFor();
        return this.sent;
    }

    nextDelta() {
        const next = this.stateFor();
        const delta = diffGameState(this.sent, next);
        this.sent = next;
        return delta ?? null;
    }

    handle([command, ...args]) {
        this.game.commands[command](this.viewer, ...args);
        this.game.continue();
        return this.nextDelta();
    }
}

// A new game at "Keep Starting Hand?", as a player sees it first
export const startAtMulligan =
    (faction = 'stark', cards = []) =>
    (context) => {
        attachFlow(context, { users, gameOptions: { manualMode: false } });
        for (const player of context.flow.allPlayers) {
            player.selectDeck(deckBuilder.buildDeck(faction, cards));
        }
        context.flow.startGame();
    };
