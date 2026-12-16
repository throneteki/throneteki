import GameServer from '../../server/gamenode/gameserver.js';
import logger from '../../server/log.js';

describe('the clocks in a game', function () {
    beforeEach(function () {
        vi.useFakeTimers();
        this.setup = (options = {}) =>
            this.setupTest({
                gameDetails: {
                    useGameTimeLimit: true,
                    gameTimeLimit: 10,
                    useChessClocks: true,
                    chessClockTimeLimit: 1,
                    chessClockDelay: 5
                },
                ...options
            });
        this.clockOf = (wrapper) =>
            this.game.getState(wrapper.player.name).players[wrapper.player.name].chessClock;
        this.isRunning = (wrapper) => this.clockOf(wrapper).startedAt !== null;
        this.timeLimit = () => this.game.getState(this.player1.player.name).timeLimit;
    });

    afterEach(function () {
        this.game.stopClocks();
        vi.useRealTimers();
    });

    it('does not run any clock during setup', function () {
        this.setup({ phase: 'setup' });
        vi.advanceTimersByTime(3600000);

        expect(this.clockOf(this.player1).timeLeft).toBe(60000);
        expect(this.clockOf(this.player2).timeLeft).toBe(60000);
        expect(this.timeLimit()).toMatchObject({ active: false, timeLeft: 600000 });

        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');
        expect(this.player1).isReadyToTakeAction();
    });

    it('runs the time limit and only the clock of the player being waited on', function () {
        this.setup();

        expect(this.timeLimit().active).toBe(true);
        expect(this.isRunning(this.player1)).toBe(true);
        expect(this.isRunning(this.player2)).toBe(false);

        this.player1.clickPrompt('Done');

        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.isRunning(this.player2)).toBe(true);
        expect(this.player2).isReadyToTakeAction();
    });

    it("sends the same clocks to every player, with no one's own view of them", function () {
        this.setup();
        vi.advanceTimersByTime(12345);

        const [first, second] = [this.player1, this.player2].map((viewer) => {
            const { players, timeLimit } = this.game.getState(viewer.player.name);
            return [timeLimit, ...Object.values(players).map((player) => player.chessClock)];
        });
        expect(first).toEqual(second);
        expect(this.player1).isReadyToTakeAction();
    });

    it('runs the right clock when the turn passes during a pause', function () {
        this.setup();
        this.game.pauseClock();
        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.timeLimit().startedAt).toBeNull();

        this.player1.clickPrompt('Done');
        expect(this.isRunning(this.player2)).toBe(false);

        this.game.pauseClock();
        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.isRunning(this.player2)).toBe(true);
        expect(this.timeLimit().startedAt).not.toBeNull();
        expect(this.player2).isReadyToTakeAction();
    });

    it('keeps the clocks paused when they are paused during setup', function () {
        this.setup({ phase: 'setup' });
        this.game.pauseClock();
        this.player1.clickPrompt('Done');
        this.player2.clickPrompt('Done');

        expect(this.game.currentPhase).toBe('plot');
        expect(this.clockOf(this.player1)).toMatchObject({ active: true, paused: true });
        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.timeLimit().startedAt).toBeNull();

        this.game.pauseClock();
        expect(this.isRunning(this.player1)).toBe(true);
        expect(this.timeLimit().startedAt).not.toBeNull();
        expect(this.player1).isReadyToTakeAction();
    });

    it('adds time to a running clock', function () {
        this.setup();
        this.player1.player.addSecondsToClock(60);
        vi.advanceTimersByTime(124999);
        expect(this.player1.player.eliminated).toBeFalsy();

        vi.advanceTimersByTime(1);
        expect(this.player1.player.eliminated).toBe(true);
    });

    it('eliminates a player who runs out of time, and tells the players', function () {
        this.setup();
        const sent = vi.fn();
        this.game.on('sendGameState', sent);
        vi.advanceTimersByTime(65000);

        expect(this.player1.player.eliminatedReason).toBe('time');
        expect(this.game.isGameOver).toBe(true);
        expect(this.game.results.winner).toBe(this.player2.player.name);
        expect(sent).toHaveBeenCalledTimes(1);
        expect(this.isRunning(this.player2)).toBe(false);
        expect(this.timeLimit().startedAt).toBeNull();
    });

    it('carries on with a melee without waiting for anyone when a player runs out of time', function () {
        this.setup({ gameFormat: 'melee', phase: 'plot' });
        for (const player of [this.player1, this.player2, this.player3]) {
            player.selectPlot('Filler Plot');
        }
        this.selectFirstPlayer(this.player1);
        this.player1.selectTitle('Hand of the King');
        this.player2.selectTitle('Master of Coin');
        this.player3.selectTitle('Crown Regent');
        expect(this.player1).isReadyToTakeAction();

        vi.advanceTimersByTime(65000);

        expect(this.player1.player.eliminated).toBe(true);
        expect(this.game.isGameOver).toBe(false);
        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.isRunning(this.player2)).toBe(true);
        expect(this.isRunning(this.player3)).toBe(false);
        expect(this.player2).isReadyToTakeAction();
    });

    it('reports an error from running out of time, rather than throwing it, and still tells the players', function () {
        this.setup();
        const error = new Error('broken');
        const sent = vi.fn();
        vi.spyOn(this.game, 'chessClockExpired').mockImplementation(() => {
            throw error;
        });
        const report = vi.spyOn(this.game, 'reportError').mockImplementation(() => {});
        this.game.on('sendGameState', sent);

        expect(() => vi.advanceTimersByTime(65000)).not.toThrow();
        expect(report).toHaveBeenCalledWith(error);
        expect(sent).toHaveBeenCalledTimes(1);
        expect(this.player1).isReadyToTakeAction();
    });

    it('announces the end of the time limit once', function () {
        this.setup();
        this.game.getPlayers().forEach((player) => player.chessClock.disable());
        const expired = vi.spyOn(this.game, 'timeLimitExpired');
        vi.advanceTimersByTime(599999);
        expect(expired).not.toHaveBeenCalled();

        vi.advanceTimersByTime(3600000);
        expect(expired).toHaveBeenCalledTimes(1);
        expect(this.player1).isReadyToTakeAction();
    });

    it('stops every clock when the game is won', function () {
        this.setup();
        this.game.concede(this.player2.player.name);

        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.timeLimit().startedAt).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('stops every clock when nobody wins', function () {
        this.setup();
        this.game.gameOverHandler.gameOver();

        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.timeLimit().startedAt).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('leaves every clock stopped when setup finishes after the game is over', function () {
        this.setup({ phase: 'setup' });
        this.game.gameOverHandler.gameOver();
        this.player1.clickPrompt('Done');
        this.player1.clickPrompt('Continue Playing');
        this.player2.clickPrompt('Continue Playing');
        this.player2.clickPrompt('Done');

        expect(this.game.currentPhase).toBe('plot');
        expect(this.isRunning(this.player1)).toBe(false);
        expect(this.isRunning(this.player2)).toBe(false);
        expect(this.timeLimit().startedAt).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
        expect(this.player1).isReadyToTakeAction();
    });

    it('announces time added to a chess clock', function () {
        this.setup();
        const alert = vi.spyOn(this.game, 'addAlert');
        this.game.chat(this.player1.player.name, '/add-chess-clock-time 60');

        expect(this.clockOf(this.player1).timeLeft).toBe(120000);
        expect(this.clockOf(this.player2).timeLeft).toBe(60000);
        expect(alert).toHaveBeenCalledTimes(1);
        expect(this.player1).isReadyToTakeAction();
    });

    it('does not announce time added in a game without chess clocks', function () {
        this.setup({ gameDetails: {} });
        const alert = vi.spyOn(this.game, 'addAlert');
        this.game.chat(this.player1.player.name, '/add-chess-clock-time 60');

        expect(alert).not.toHaveBeenCalled();
        expect(this.player1).isReadyToTakeAction();
    });

    it('does not announce time added to, or pause, a clock that has stopped for good', function () {
        this.setup({ gameFormat: 'melee', phase: 'plot' });
        this.game.concede(this.player3.player.name);
        const alert = vi.spyOn(this.game, 'addAlert');
        this.game.chat(this.player3.player.name, '/add-chess-clock-time 60');
        expect(alert).not.toHaveBeenCalled();

        this.game.pauseClock();
        expect(this.clockOf(this.player3)).toMatchObject({ paused: false, timeLeft: 60000 });
        expect(this.clockOf(this.player1).paused).toBe(true);
        expect(this.player1).isReadyToTakeAction();
    });

    it('stops every clock when the game node closes the game', function () {
        // Winston leaves a timer of its own behind when it writes
        const log = vi.spyOn(logger, 'info').mockImplementation(() => {});
        this.setup();
        const server = Object.assign(Object.create(GameServer.prototype), {
            games: { [this.game.id]: this.game },
            gameSocket: { send: () => true }
        });
        server.closeGame(this.game);

        expect(server.games).toEqual({});
        expect(vi.getTimerCount()).toBe(0);
        log.mockRestore();
    });
});
