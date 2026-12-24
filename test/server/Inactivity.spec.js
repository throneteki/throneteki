describe('tracking a player the game is waiting on', function () {
    const minutes = (count) => count * 60 * 1000;

    beforeEach(function () {
        vi.useFakeTimers();
        this.setupTest({
            phase: 'marshal',
            player1: { hand: ['Hedge Knight', 'Tumblestone Knight'] }
        });
        this.idle = this.player1.player;
        this.waiting = this.player2.player;
        this.inactivity = this.game.inactivityHandler;
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    it('tracks the player the game is waiting on, and not the one waiting', function () {
        vi.advanceTimersByTime(minutes(1));

        expect(this.inactivity.waitedFor(this.idle)).toBe(minutes(1));
        expect(this.inactivity.waitedFor(this.waiting)).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });

    it('does not report a wait shorter than 3 minutes', function () {
        vi.advanceTimersByTime(minutes(3) - 1);
        this.player1.clickCard(this.hedgeKnight);

        expect(this.inactivity.takeReports()).toEqual([]);
        expect(this.player1).isReadyToTakeAction();
    });

    it('reports a wait of 3 minutes that ends when the player marshals a card', function () {
        vi.advanceTimersByTime(minutes(3));
        this.player1.clickCard(this.hedgeKnight);
        expect(this.hedgeKnight.location).toBe('play area');

        expect(this.inactivity.takeReports()).toEqual([
            { player: this.idle.name, waited: minutes(3), ended: 'acted', disconnectedFor: 0 }
        ]);
        expect(this.inactivity.takeReports()).toEqual([]);
        expect(this.inactivity.waitedFor(this.idle)).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });

    it('does not start the wait again for a command that does not move the game on', function () {
        vi.advanceTimersByTime(minutes(4));
        this.game.menuButton(this.idle.name, 'nothing', 'nothing', 'stale-prompt');
        this.game.continue();

        expect(this.inactivity.waitedFor(this.idle)).toBe(minutes(4));
        expect(this.inactivity.takeReports()).toEqual([]);
        expect(this.player1).isReadyToTakeAction();
    });

    it('does not start the wait again when the opponent chats', function () {
        vi.advanceTimersByTime(minutes(4));
        this.game.chat(this.waiting.name, 'Are you there?');
        this.game.continue();

        expect(this.inactivity.waitedFor(this.idle)).toBe(minutes(4));
        expect(this.player1).isReadyToTakeAction();
    });

    it('moves the wait to the opponent once the player is done', function () {
        vi.advanceTimersByTime(minutes(4));
        this.player1.clickPrompt('Done');

        expect(this.inactivity.takeReports()).toEqual([
            expect.objectContaining({ player: this.idle.name, ended: 'acted' })
        ]);
        expect(this.inactivity.waitedFor(this.idle)).toBe(0);
        vi.advanceTimersByTime(minutes(1));
        expect(this.inactivity.waitedFor(this.waiting)).toBe(minutes(1));
        expect(this.player2).isReadyToTakeAction();
    });

    it('reports how long the player was disconnected', function () {
        vi.advanceTimersByTime(minutes(1));
        this.game.disconnect(this.idle.name);
        vi.advanceTimersByTime(minutes(3));
        this.inactivity.finishAll('game closed');

        expect(this.inactivity.takeReports()).toEqual([
            {
                player: this.idle.name,
                waited: minutes(4),
                ended: 'game closed',
                disconnectedFor: minutes(3)
            }
        ]);
    });

    it('reports a wait that ends with the game', function () {
        vi.advanceTimersByTime(minutes(5));
        this.game.concede(this.waiting.name);
        this.game.continue();

        expect(this.inactivity.takeReports()).toEqual([
            expect.objectContaining({ player: this.idle.name, ended: 'game over' })
        ]);
    });

    it('does not let a player leave with no result while the opponent is connected', function () {
        vi.advanceTimersByTime(minutes(10));

        expect(this.game.canSafelyLeave(this.waiting)).toBe(false);
        expect(this.player1).isReadyToTakeAction();
    });
});

describe('waiting on players choosing plots at the same time', function () {
    beforeEach(function () {
        vi.useFakeTimers();
        this.setupTest({
            phase: 'plot',
            player1: { plotDeck: ['A Noble Cause', 'Sneak Attack'] },
            player2: { plotDeck: ['A Noble Cause', 'Sneak Attack'] }
        });
        this.inactivity = this.game.inactivityHandler;
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    it('waits on nobody while both players are choosing', function () {
        vi.advanceTimersByTime(10 * 60 * 1000);

        expect(this.inactivity.waitedFor(this.player1.player)).toBe(0);
        expect(this.inactivity.waitedFor(this.player2.player)).toBe(0);
    });

    it('waits on the player still choosing once the other has chosen', function () {
        this.player1.selectPlot('A Noble Cause');
        vi.advanceTimersByTime(1000);

        expect(this.inactivity.waitedFor(this.player1.player)).toBe(0);
        expect(this.inactivity.waitedFor(this.player2.player)).toBe(1000);
    });
});
