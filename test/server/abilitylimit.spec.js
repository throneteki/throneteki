import EventEmitter from 'events';
import AbilityLimit from '../../server/game/abilitylimit.js';

describe('AbilityLimit', function () {
    beforeEach(function () {
        this.eventEmitterSpy = { on: vi.fn(), removeListener: vi.fn() };

        this.limit = AbilityLimit.repeatable(2, 'onEventForReset');
    });

    describe('increment()', function () {
        it('should increase the use count', function () {
            this.limit.increment();
            expect(this.limit.useCount).toBe(1);
        });
    });

    it('evaluates a function-based maximum against the current context', function () {
        const dynamicLimit = AbilityLimit.repeatable(
            (context) => context.game.getOpponents(context.player).length,
            'onEventForReset'
        );
        const context = {
            player: {},
            game: { getOpponents: vi.fn().mockReturnValue([{}, {}]) }
        };
        dynamicLimit.increment();
        dynamicLimit.increment();

        expect(dynamicLimit.isAtMax(context)).toBe(true);
        context.game.getOpponents.mockReturnValue([{}, {}, {}]);
        expect(dynamicLimit.isAtMax(context)).toBe(false);
    });

    describe('isAtMax', function () {
        describe('when below the max', function () {
            beforeEach(function () {
                this.limit.increment();
            });

            it('should return false', function () {
                expect(this.limit.isAtMax()).toBe(false);
            });
        });

        describe('when at the max', function () {
            beforeEach(function () {
                this.limit.increment();
                this.limit.increment();
            });

            it('should return false', function () {
                expect(this.limit.isAtMax()).toBe(true);
            });
        });
    });

    describe('registerEvents()', function () {
        it('should register the event', function () {
            this.limit.registerEvents(this.eventEmitterSpy);
            expect(this.eventEmitterSpy.on).toHaveBeenCalledWith(
                'onEventForReset',
                expect.any(Function)
            );
        });
    });

    describe('unregisterEvents()', function () {
        it('should remove the event', function () {
            this.limit.unregisterEvents(this.eventEmitterSpy);
            expect(this.eventEmitterSpy.removeListener).toHaveBeenCalledWith(
                'onEventForReset',
                expect.any(Function)
            );
        });

        it('should reset the count to 0', function () {
            this.limit.increment();
            this.limit.unregisterEvents(this.eventEmitterSpy);
            expect(this.limit.useCount).toBe(0);
        });
    });

    describe('resetting the use count', function () {
        beforeEach(function () {
            this.eventEmitter = new EventEmitter();

            this.limit.registerEvents(this.eventEmitter);
            this.limit.increment();
        });

        afterEach(function () {
            this.limit.unregisterEvents(this.eventEmitter);
        });

        it('should set the use count to 0', function () {
            this.eventEmitter.emit('onEventForReset');
            expect(this.limit.useCount).toBe(0);
        });
    });
});

describe('AbilityLimit.perPhase', function () {
    beforeEach(function () {
        this.game = new EventEmitter();
        this.game.currentPhase = 'challenge';
        this.limit = AbilityLimit.perPhase(1);
        this.limit.registerEvents(this.game);
        this.context = { player: {} };
    });

    afterEach(function () {
        this.limit.unregisterEvents(this.game);
    });

    it('counts uses during a phase', function () {
        this.limit.increment(this.context.player);

        expect(this.limit.isAtMax(this.context)).toBe(true);
    });

    it('resets when the phase ends', function () {
        this.limit.increment(this.context.player);
        this.game.emit('onPhaseEnded');

        expect(this.limit.useCount).toBe(0);
    });

    describe('between phases, at the end of a phase or of a round', function () {
        beforeEach(function () {
            this.limit.increment(this.context.player);
            this.game.emit('onPhaseEnded');
            this.game.currentPhase = '';
        });

        it('does not apply', function () {
            this.limit.increment(this.context.player);

            expect(this.limit.isAtMax(this.context)).toBe(false);
        });

        it('does not count uses against the next phase', function () {
            this.limit.increment(this.context.player);
            this.limit.increment(this.context.player);
            this.game.currentPhase = 'plot';

            expect(this.limit.useCount).toBe(0);
            expect(this.limit.isAtMax(this.context)).toBe(false);
        });
    });
});
