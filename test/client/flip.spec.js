import {
    changeBetween,
    holdAfterReturns,
    keyframesFor,
    landingFrames,
    planFlip,
    flipConfig,
    scheduleFlip,
    sequenceDelays,
    turnAxis
} from '../../client/flip.js';
import { slapConfig } from '../../client/tableFeel.js';

const card = (left, top, extra = {}) => ({
    el: { isConnected: true },
    left,
    top,
    width: 64,
    height: 90,
    slot: { left, top, width: 64, height: 90 },
    rot: 0,
    ...extra
});

describe('planFlip', function () {
    it('moves a card from where it was to where it is now', function () {
        const before = new Map([['a', card(100, 200)]]);
        const after = new Map([['a', card(300, 50)]]);

        const plan = planFlip({ before, after });

        expect(plan).toHaveLength(1);
        expect(plan[0]).toMatchObject({ type: 'move', dx: -200, dy: 150 });
    });

    it('moves only the carried card back, leaving what is attached to it where it is', function () {
        const slotEl = { id: 'slot' };
        const before = new Map([['a', card(300, 400, { el: null, solo: true })]]);
        const after = new Map([
            [
                'a',
                card(100, 160, {
                    slotEl,
                    holdsCards: true,
                    slot: { left: 100, top: 200, width: 64, height: 90 }
                })
            ]
        ]);

        const plan = planFlip({ before, after });

        expect(plan[0]).toMatchObject({ el: slotEl, dx: 200, dy: 200 });
    });

    it('moves a carried card with nothing on it as a whole', function () {
        const before = new Map([['a', card(300, 400, { el: null, solo: true })]]);
        const after = new Map([['a', card(100, 200, { slotEl: {}, holdsCards: false })]]);

        expect(planFlip({ before, after })[0]).toMatchObject({ dx: 200, dy: 200 });
        expect(planFlip({ before, after })[0].el).toBe(after.get('a').el);
    });

    it('ignores cards that have not moved', function () {
        const before = new Map([['a', card(100, 200)]]);
        const after = new Map([['a', card(100.4, 200.3)]]);

        expect(planFlip({ before, after })).toEqual([]);
    });

    it('draws a new hand card from its owner draw deck', function () {
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            ['new', card(500, 400, { from: 'alice' })]
        ]);
        const decks = new Map([['alice', { left: 700, top: 380 }]]);

        const plan = planFlip({ before, after, decks });

        expect(plan).toHaveLength(1);
        expect(plan[0]).toMatchObject({ type: 'move', dx: 200, dy: -20 });
    });

    it('fades in a new card with no known origin', function () {
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            ['new', card(500, 400)]
        ]);

        expect(planFlip({ before, after }).map((item) => item.type)).toEqual(['fade']);
    });

    it('exits a card that was removed from the page', function () {
        const gone = card(10, 20, { el: { isConnected: false } });
        const before = new Map([
            ['x', card(0, 0)],
            ['gone', gone]
        ]);
        const after = new Map([['x', card(0, 0)]]);

        const plan = planFlip({ before, after });

        expect(plan).toHaveLength(1);
        expect(plan[0]).toMatchObject({ type: 'exit', rect: gone });
    });

    it('plays nothing when there was no earlier board to compare with', function () {
        const after = new Map([['a', card(1, 2)]]);

        expect(planFlip({ before: new Map(), after })).toEqual([]);
        expect(planFlip({ before: null, after })).toEqual([]);
    });
});

describe('rotation and scheduling', function () {
    it('turns a card that is rebuilt in a rotated position', function () {
        const before = new Map([['a', card(100, 200, { source: 'play area' })]]);
        const dead = card(400, 300, {
            source: 'dead pile',
            rot: 90,
            slot: { left: 400, top: 310, width: 90, height: 64 }
        });
        const after = new Map([['a', dead]]);

        const [move] = planFlip({ before, after });

        expect(move).toMatchObject({ type: 'move', rotate: -90, travel: true });
        expect(move.dx).toBeCloseTo(132 - 445);
        expect(move.dy).toBeCloseTo(245 - 342);
        expect(move.origin).toEqual({ x: 445 - 400, y: 342 - 300 });
    });

    it('does not turn a card that is the same element, as kneeling is a transition', function () {
        const el = { isConnected: true };
        const before = new Map([['a', card(100, 200, { el })]]);
        const after = new Map([['a', card(100, 260, { el, rot: 90 })]]);

        expect(planFlip({ before, after })[0]).toMatchObject({ rotate: 0, dy: -60 });
    });

    it('closes the gap once the only card that left it lands', function () {
        const before = new Map([
            ['leaves', card(100, 0, { source: 'hand' })],
            ['stay', card(200, 0, { source: 'hand' })]
        ]);
        const after = new Map([
            ['stay', card(100, 0, { source: 'hand' })],
            ['leaves', card(500, 300, { source: 'play area' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));

        const shift = scheduled.find((item) => item.el === after.get('stay').el);
        const leaves = scheduled.find((item) => item.el === after.get('leaves').el);

        expect(leaves).toMatchObject({ delay: 0, duration: 380 });
        expect(shift).toMatchObject({ delay: slapConfig.move, duration: slapConfig.move });
    });

    it('holds a card back until a card it waits on has itself left, along a chain of areas', function () {
        const before = new Map([
            ['x', card(0, 0, { source: 'discard pile' })],
            ['z', card(100, 0, { source: 'hand' })],
            ['y', card(200, 0, { source: 'dead pile' })]
        ]);
        const after = new Map([
            ['y', card(300, 300, { source: 'play area' })],
            ['x', card(400, 100, { source: 'dead pile' })],
            ['z', card(500, 200, { source: 'discard pile' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const byEl = (uuid) => scheduled.find((item) => item.el === after.get(uuid).el);
        const landed = (item) => item.delay + slapConfig.move;

        expect(byEl('x').delay).toBeGreaterThanOrEqual(landed(byEl('y')));
        expect(byEl('z').delay).toBeGreaterThanOrEqual(landed(byEl('x')));
    });

    it('does not hold back either card when two areas swap cards', function () {
        const before = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', card(100, 300, { source: 'play area' })]
        ]);
        const after = new Map([
            ['a', card(100, 300, { source: 'play area' })],
            ['b', card(0, 0, { source: 'hand' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const byEl = (uuid) => scheduled.find((item) => item.el === after.get(uuid).el);

        expect(byEl('a').delay).toBe(0);
        expect(byEl('b').delay).toBe(380);
    });

    it("does not hold a card arriving in one player's area for a card leaving another player's", function () {
        const before = new Map([
            ['mine', card(0, 0, { source: 'hand', owner: 'bob' })],
            ['theirs', card(100, 0, { source: 'play area', owner: 'alice' })]
        ]);
        const after = new Map([
            ['mine', card(100, 300, { source: 'play area', owner: 'bob' })],
            ['theirs', card(400, 100, { source: 'dead pile', owner: 'alice' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const byEl = (uuid) => scheduled.find((item) => item.el === after.get(uuid).el);

        expect(byEl('mine').delay).toBe(0);
    });

    it("shifts one player's row at its own pace when a card leaves another player's row", function () {
        const before = new Map([
            ['left', card(0, 0, { source: 'play area', owner: 'alice' })],
            ['stays', card(100, 0, { source: 'play area', owner: 'alice' })],
            ['theirs', card(0, 300, { source: 'play area', owner: 'bob' })],
            ['shifted', card(100, 300, { source: 'play area', owner: 'bob' })]
        ]);
        const after = new Map([
            ['left', card(400, 100, { source: 'dead pile', owner: 'alice' })],
            ['stays', card(0, 0, { source: 'play area', owner: 'alice' })],
            ['theirs', card(400, 400, { source: 'hand', owner: 'bob' })],
            ['shifted', card(0, 300, { source: 'play area', owner: 'bob' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const byEl = (uuid) => scheduled.find((item) => item.el === after.get(uuid).el);

        expect(byEl('shifted').delay).toBe(byEl('theirs').delay + byEl('theirs').duration);
        expect(byEl('stays').delay).toBe(byEl('left').delay + slapConfig.move);
    });

    it('sends several cards one at a time, whichever areas they move between', function () {
        const before = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', card(100, 0, { source: 'hand' })],
            ['c', card(200, 0, { source: 'hand' })],
            ['d', card(300, 0, { source: 'hand' })]
        ]);
        const after = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', card(500, 300, { source: 'discard pile' })],
            ['c', card(100, 0, { source: 'hand' })],
            ['d', card(500, 300, { source: 'discard pile' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const byEl = (uuid) => scheduled.find((item) => item.el === after.get(uuid).el);

        expect(byEl('b')).toMatchObject({ delay: 0, duration: 320 });
        expect(byEl('d')).toMatchObject({ delay: 380, duration: 320 });
    });

    it('closes up a gap only once every card that left the row has landed', function () {
        const before = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', card(100, 0, { source: 'hand' })],
            ['c', card(200, 0, { source: 'hand' })],
            ['d', card(300, 0, { source: 'hand' })]
        ]);
        const after = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', card(500, 300, { source: 'discard pile' })],
            ['c', card(100, 0, { source: 'hand' })],
            ['d', card(500, 300, { source: 'discard pile' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const shift = scheduled.find((item) => item.el === after.get('c').el);

        expect(shift).toMatchObject({
            delay: 380 + slapConfig.move,
            duration: slapConfig.move
        });
        expect(shift.travel).toBe(false);
    });

    it('closes a gap as fast as the last card left it, not across every card that left', function () {
        const before = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', card(100, 0, { source: 'hand' })],
            ['c', card(200, 0, { source: 'hand' })]
        ]);
        const after = new Map([
            ['a', card(500, 300, { source: 'discard pile' })],
            ['b', card(500, 300, { source: 'discard pile' })],
            ['c', card(0, 0, { source: 'hand' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const shift = scheduled.find((item) => item.el === after.get('c').el);

        expect(shift).toMatchObject({
            delay: 380 + slapConfig.move,
            duration: slapConfig.move,
            easing: slapConfig.easing
        });
    });

    it('opens a slot in a row quickly as the first card arriving in it sets off', function () {
        const before = new Map([
            ['x', card(0, 0, { source: 'play area' })],
            ['y', card(100, 0, { source: 'play area' })],
            ['p', card(0, 300, { source: 'hand' })],
            ['q', card(100, 300, { source: 'hand' })]
        ]);
        const after = new Map([
            ['x', card(0, 0, { source: 'play area' })],
            ['p', card(100, 0, { source: 'play area' })],
            ['q', card(200, 0, { source: 'play area' })],
            ['y', card(300, 0, { source: 'play area' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after }));
        const shift = scheduled.find((item) => item.el === after.get('y').el);

        expect(shift).toMatchObject({ delay: 0, duration: slapConfig.move });
    });

    it('draws one card at a time, each after the previous one lands', function () {
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            ['d1', card(500, 400, { from: 'alice' })],
            ['d2', card(560, 400, { from: 'alice' })],
            ['d3', card(620, 400, { from: 'alice' })]
        ]);
        const decks = new Map([['alice', { left: 700, top: 380 }]]);

        const scheduled = scheduleFlip(planFlip({ before, after, decks }));

        expect(scheduled.map((item) => item.delay)).toEqual([0, 380, 760]);
        expect(scheduled[1].delay - scheduled[0].delay).toBeGreaterThanOrEqual(
            scheduled[0].duration
        );
    });

    it('moves a revealed plot from its plot deck without drawing it sequentially', function () {
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            ['plot', card(100, 50, { from: 'plots:alice' })]
        ]);
        const decks = new Map([['plots:alice', { left: 100, top: 200 }]]);

        const [move] = scheduleFlip(planFlip({ before, after, decks }));

        expect(move).toMatchObject({ type: 'move', dy: 150, delay: 0 });
        expect(move.sequential).toBeFalsy();
    });
});

describe('cards that leave for a pile', function () {
    const gone = (left, top, source) => card(left, top, { source, el: { isConnected: false } });
    const pile = { source: 'discard pile', left: 800, top: 500 };

    it('flies a removed card to the pile it was moved into', function () {
        const before = new Map([
            ['x', card(0, 0)],
            ['b', gone(100, 0, 'hand')]
        ]);
        const after = new Map([['x', card(0, 0)]]);

        const [ghost] = planFlip({ before, after, findPile: () => pile });

        expect(ghost).toMatchObject({ type: 'ghost', dx: 700, dy: 500, travel: true });
    });

    it('fades a removed card when no pile has it', function () {
        const before = new Map([
            ['x', card(0, 0)],
            ['b', gone(100, 0, 'hand')]
        ]);
        const after = new Map([['x', card(0, 0)]]);

        expect(planFlip({ before, after })[0].type).toBe('exit');
    });

    it('discards several cards from a hand one at a time, then closes the gap', function () {
        const before = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', gone(100, 0, 'hand')],
            ['c', card(200, 0, { source: 'hand' })],
            ['d', gone(300, 0, 'hand')]
        ]);
        const after = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['c', card(100, 0, { source: 'hand' })]
        ]);

        const scheduled = scheduleFlip(planFlip({ before, after, findPile: () => pile }));
        const ghosts = scheduled.filter((item) => item.type === 'ghost');

        expect(ghosts.map((item) => item.delay)).toEqual([0, 380]);
        expect(scheduled.find((item) => item.el === after.get('c').el)).toMatchObject({
            delay: 380 + slapConfig.move,
            duration: slapConfig.move
        });
    });

    it('brings a new card into a row only once the cards leaving it have gone', function () {
        const before = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['b', gone(100, 0, 'hand')],
            ['c', card(200, 0, { source: 'hand' })]
        ]);
        const after = new Map([
            ['a', card(0, 0, { source: 'hand' })],
            ['c', card(100, 0, { source: 'hand' })],
            ['d', card(200, 0, { source: 'hand', from: 'alice' })]
        ]);
        const decks = new Map([['alice', { left: 700, top: 380 }]]);

        const scheduled = scheduleFlip(planFlip({ before, after, decks, findPile: () => pile }));
        const ghost = scheduled.find((item) => item.type === 'ghost');
        const drawn = scheduled.find((item) => item.el === after.get('d').el);
        const shift = scheduled.find((item) => item.el === after.get('c').el);

        expect(drawn.delay).toBeGreaterThanOrEqual(ghost.delay + slapConfig.move);
        expect(shift.delay).toBe(ghost.delay + slapConfig.move);
    });

    it('closes the gap a faded card leaves once it has faded', function () {
        const before = new Map([
            ['a', gone(0, 0, 'hand')],
            ['b', card(100, 0, { source: 'hand' })]
        ]);
        const after = new Map([['b', card(0, 0, { source: 'hand' })]]);

        const scheduled = scheduleFlip(planFlip({ before, after }));

        expect(scheduled.find((item) => item.el === after.get('b').el)).toMatchObject({
            delay: flipConfig.exitDuration,
            duration: flipConfig.exitDuration
        });
    });
});

describe('stacking onto a pile', function () {
    const gone = (left, source) => card(left, 0, { source, el: { isConnected: false } });
    const depths = { deep: 2, middle: 1 };
    const findPile = (uuid) => ({
        source: 'discard pile',
        left: 800,
        top: 500,
        depth: depths[uuid]
    });

    it('sends the deepest cards first so the card that stays on top lands last', function () {
        const before = new Map([
            ['top', card(0, 0, { source: 'hand' })],
            ['middle', gone(100, 'hand')],
            ['deep', gone(200, 'hand')]
        ]);
        const after = new Map([['top', card(500, 300, { source: 'discard pile' })]]);

        const scheduled = scheduleFlip(planFlip({ before, after, findPile }));
        const order = [...scheduled].sort((a, b) => a.delay - b.delay);

        expect(order.map((item) => item.type)).toEqual(['ghost', 'ghost', 'move']);
        expect(order[0].dx).toBe(800 - 200);
        expect(order[1].dx).toBe(800 - 100);
    });

    it('ignores a card that was removed without an element to animate', function () {
        const before = new Map([
            ['x', card(0, 0)],
            ['carried', card(5, 5, { el: null })]
        ]);
        const after = new Map([['x', card(0, 0)]]);

        expect(planFlip({ before, after })).toEqual([]);
    });
});

describe('attachments and duplicates', function () {
    it('slides an attachment from the hand to under its card', function () {
        const before = new Map([
            ['parent', card(300, 300, { source: 'play area' })],
            ['aura', card(50, 600, { source: 'hand' })]
        ]);
        const after = new Map([
            ['parent', card(300, 300, { source: 'play area' })],
            ['aura', card(300, 420, { source: 'attached', parent: 'parent' })]
        ]);

        const [move] = planFlip({ before, after });

        expect(move).toMatchObject({
            type: 'move',
            dx: -250,
            dy: 180,
            travel: true,
            nested: true
        });
    });

    it('does not move an attachment twice when its card moves', function () {
        const before = new Map([
            ['parent', card(300, 300, { source: 'play area' })],
            ['aura', card(300, 420, { source: 'attached', parent: 'parent' })]
        ]);
        const after = new Map([
            ['parent', card(400, 300, { source: 'play area' })],
            ['aura', card(400, 420, { source: 'attached', parent: 'parent' })]
        ]);

        const plan = planFlip({ before, after });

        expect(plan).toHaveLength(1);
        expect(plan[0]).toMatchObject({ uuid: 'parent', dx: -100 });
    });

    it('flies an attachment away on its own when its card leaves play', function () {
        const gone = (uuid, left, top, parent) => [
            uuid,
            card(left, top, {
                source: parent ? 'attached' : 'play area',
                el: { isConnected: false }
            })
        ];
        const before = new Map([gone('parent', 300, 300), gone('aura', 300, 420, 'parent')]);
        const after = new Map([['x', card(0, 0)]]);
        const findPile = (uuid) => ({
            source: 'discard pile',
            left: 900,
            top: 100,
            depth: uuid === 'aura' ? 1 : 0
        });

        const plan = planFlip({ before: new Map([...before, ['x', card(0, 0)]]), after, findPile });

        expect(plan.map((item) => item.type)).toEqual(['ghost', 'ghost']);
        expect(plan[1]).toMatchObject({ dx: 600, dy: -320 });
    });
});

describe('putting a hand back into the deck', function () {
    const gone = (uuid, left) => [
        uuid,
        card(left, 600, { source: 'hand', from: 'alice', el: { isConnected: false } })
    ];
    const decks = new Map([['alice', { left: 900, top: 500 }]]);

    it('sends every card to the deck together, with no stagger', function () {
        const before = new Map([['x', card(0, 0)], gone('a', 0), gone('b', 70), gone('c', 140)]);
        const after = new Map([['x', card(0, 0)]]);

        const scheduled = scheduleFlip(planFlip({ before, after, decks }));
        const ghosts = scheduled.filter((item) => item.type === 'ghost');

        expect(ghosts).toHaveLength(3);
        expect(ghosts.every((item) => item.returning && item.delay === 0)).toBe(true);
        expect(new Set(ghosts.map((item) => item.duration)).size).toBe(1);
    });

    it('waits for the cards to return and the shuffle before the next hand is drawn', function () {
        const before = new Map([['x', card(0, 0)], gone('a', 0), gone('b', 70)]);
        const after = new Map([
            ['x', card(0, 0)],
            ['n1', card(0, 600, { source: 'hand', from: 'alice' })]
        ]);

        const plan = planFlip({ before, after, decks });
        const [draw] = scheduleFlip(plan).filter((item) => item.sequential);

        expect(holdAfterReturns(plan)).toBe(380 + 600);
        expect(draw.delay).toBe(980);
    });

    it('does not pause for a single card put back', function () {
        const before = new Map([['x', card(0, 0)], gone('a', 0)]);
        const after = new Map([['x', card(0, 0)]]);

        expect(holdAfterReturns(planFlip({ before, after, decks }))).toBe(0);
    });
});

describe('keyframesFor', function () {
    it('slides an attachment in level with its resting place, behind its card and the others on it', function () {
        const frames = keyframesFor({
            type: 'move',
            dx: 5,
            dy: 6,
            rotate: 0,
            travel: true,
            nested: true,
            z: 197
        });

        expect(frames.map((frame) => frame.zIndex)).toEqual(['197', '197']);
    });

    it('falls back to just under a card when the resting level is unknown', function () {
        const frames = keyframesFor({ type: 'move', dx: 1, dy: 1, rotate: 0, nested: true });

        expect(frames[0].zIndex).toBe('199');
    });

    it('keeps a drawn card hidden until its turn, then shows it at the deck', function () {
        const frames = keyframesFor({ type: 'move', dx: 5, dy: 6, rotate: 0, sequential: true });

        expect(frames[0]).toMatchObject({ opacity: 0, offset: 0 });
        expect(frames[1]).toMatchObject({ opacity: 1, transform: frames[0].transform });
        expect(frames[2].transform).toBe('translate(0, 0) rotate(0deg)');
    });

    it('keeps cards that only shift level with the rest of the hand', function () {
        const frames = keyframesFor({ type: 'move', dx: 5, dy: 6, rotate: 0, travel: false });

        expect(frames[0].zIndex).toBe('200');
    });

    it('keeps other moves visible while they wait', function () {
        const frames = keyframesFor({ type: 'move', dx: 5, dy: 6, rotate: 0, travel: true });

        expect(frames).toHaveLength(2);
        expect(frames[0].opacity).toBeUndefined();
        expect(frames[0].zIndex).toBe('205');
    });

    it('starts a card that changes size at its old size, from the corner its move lines up', function () {
        const frames = keyframesFor({ type: 'move', dx: 5, dy: 6, rotate: 0, size: 1.5 });

        expect(frames[0]).toMatchObject({
            transform: 'translate(5px, 6px) rotate(0deg) scale(1.5)',
            transformOrigin: '0 0'
        });
        expect(frames[1].transform).toBe('translate(0, 0) rotate(0deg) scale(1)');
    });

    it('changes the size of a turning card about its middle', function () {
        const frames = keyframesFor({
            type: 'move',
            dx: 5,
            dy: 6,
            rotate: 90,
            size: 0.5,
            origin: { x: 32, y: 45 }
        });

        expect(frames[0]).toMatchObject({
            transform: 'translate(5px, 6px) rotate(90deg) scale(0.5)',
            transformOrigin: '32px 45px'
        });
    });
});

describe('cards drawn at different sizes', function () {
    it('gives a card moving from a big hand to a small pile the size it was', function () {
        const before = new Map([['a', card(100, 200, { source: 'hand', scale: 1.5 })]]);
        const after = new Map([['a', card(300, 50, { source: 'discard pile', scale: 0.75 })]]);

        expect(planFlip({ before, after })[0].size).toBe(2);
    });

    it('shrinks a card that flies into a pile to the size the pile draws its cards at', function () {
        const before = new Map([
            ['x', card(0, 0)],
            ['b', card(100, 0, { source: 'hand', scale: 1.5, el: { isConnected: false } })]
        ]);
        const after = new Map([['x', card(0, 0)]]);
        const pile = { source: 'discard pile', left: 800, top: 500, scale: 0.75 };

        const [ghost] = planFlip({ before, after, findPile: () => pile });

        expect(ghost.size).toBe(0.5);
    });

    it('grows a card drawn from a small deck into a big hand', function () {
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            ['a', card(100, 200, { source: 'hand', from: 'deck:p1', scale: 1.5 })]
        ]);
        const decks = new Map([['deck:p1', { left: 500, top: 600, scale: 0.75 }]]);

        const draw = planFlip({ before, after, decks }).find((item) => item.uuid === 'a');

        expect(draw.size).toBe(0.5);
    });

    it('leaves the size alone when both ends are drawn at the same size', function () {
        const before = new Map([['a', card(100, 200, { scale: 1 })]]);
        const after = new Map([['a', card(300, 50, { scale: 1 })]]);

        expect(planFlip({ before, after })[0].size).toBeUndefined();
    });
});

describe('landingFrames', function () {
    it('lifts a travelling card, then drops it to its resting level before it arrives', function () {
        const frames = landingFrames({ type: 'move', travel: true });

        expect(frames.map((frame) => frame.zIndex)).toEqual(['205', '205', '200']);
        expect(frames[1].offset).toBeLessThan(1);
    });

    it('leaves cards that only shift and attachments alone', function () {
        expect(landingFrames({ type: 'move', travel: false })).toBeNull();
        expect(landingFrames({ type: 'move', travel: true, nested: true })).toBeNull();
    });
});

describe('sequenceDelays', function () {
    it('has no delay for a single card', function () {
        expect(sequenceDelays(1)).toEqual([0]);
        expect(sequenceDelays(0)).toEqual([]);
    });

    it('releases one card per step', function () {
        expect(sequenceDelays(3)).toEqual([0, 380, 760]);
    });

    it('shrinks the step so the total stays within the cap', function () {
        const delays = sequenceDelays(21);

        expect(delays[0]).toBe(0);
        expect(delays[20] + flipConfig.duration).toBeCloseTo(flipConfig.maxSequence);
    });
});

describe('turning cards over', function () {
    const back = '/img/cards/cardback.png';
    const decks = new Map([['alice', { left: 900, top: 500 }]]);

    it('turns a card over where it is when its face changes', function () {
        const before = new Map([['a', card(100, 200, { face: back })]]);
        const after = new Map([['a', card(100, 200, { face: '/img/cards/01001.png' })]]);

        expect(planFlip({ before, after })).toEqual([
            expect.objectContaining({ type: 'turn', uuid: 'a', turnFrom: back, reveal: true })
        ]);
    });

    it('does not flash a reveal when a card is turned facedown', function () {
        const before = new Map([['a', card(100, 200, { face: '/img/cards/01001.png' })]]);
        const after = new Map([['a', card(100, 200, { face: back })]]);

        const [item] = planFlip({ before, after });

        expect(item).toMatchObject({ type: 'turn', turnFrom: '/img/cards/01001.png' });
        expect(item.reveal).toBe(false);
    });

    it('turns a card that moves and changes face in the same move', function () {
        const before = new Map([['a', card(100, 200, { face: back, source: 'shadows' })]]);
        const after = new Map([
            ['a', card(400, 50, { face: '/img/cards/01001.png', source: 'play area' })]
        ]);

        const [item] = planFlip({ before, after });

        expect(item).toMatchObject({ type: 'move', turnFrom: back, reveal: true });
    });

    it('turns a card drawn from the deck face up on its way', function () {
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            [
                'n',
                card(0, 600, {
                    source: 'hand',
                    from: 'alice',
                    face: '/img/cards/01001.png'
                })
            ]
        ]);

        const draw = planFlip({ before, after, decks }).find((item) => item.uuid === 'n');

        expect(draw).toMatchObject({ type: 'move', turnFrom: back, reveal: true });
    });

    it('leaves a card from the deck facedown when it arrives facedown', function () {
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            ['n', card(0, 600, { source: 'hand', from: 'alice', face: back })]
        ]);

        const draw = planFlip({ before, after, decks }).find((item) => item.uuid === 'n');

        expect(draw.turnFrom).toBeUndefined();
    });

    it('does nothing when the face is the same or unknown', function () {
        const same = new Map([['a', card(100, 200, { face: back })]]);

        expect(
            planFlip({ before: same, after: new Map([['a', card(100, 200, { face: back })]]) })
        ).toEqual([]);
        expect(
            planFlip({
                before: new Map([['a', card(100, 200)]]),
                after: new Map([['a', card(100, 200, { face: back })]])
            })
        ).toEqual([]);
    });
});

describe('changeBetween', function () {
    const back = '/img/cards/cardback.png';
    const face = '/img/cards/01001.png';

    it('turns the card over when the face it shows is different at the other end', function () {
        const change = changeBetween({ source: 'hand', face }, { source: 'draw deck', face: back });

        expect(change).toMatchObject({ travel: true, turnFrom: face, turnTo: back, reveal: false });
    });

    it('flashes a reveal only when the card ends face up', function () {
        expect(changeBetween({ face: back }, { face }).reveal).toBe(true);
    });

    it('turns the card to the angle it lies at in the other place', function () {
        expect(changeBetween({ rot: 90 }, { rot: 0 }).rotate).toBe(90);
        expect(changeBetween({ rot: 0 }, { rot: 90 }).rotate).toBe(-90);
        expect(changeBetween({ rot: 90 }, { rot: 90 }).rotate).toBe(0);
    });

    it('shows nothing extra when the face and the angle are the same, or the face is unknown', function () {
        expect(changeBetween({ source: 'hand', face }, { source: 'hand', face })).toEqual({
            travel: false,
            rotate: 0
        });
        expect(changeBetween({ face }, {}).turnFrom).toBeUndefined();
    });
});

describe('a card going into a pile it is not drawn in', function () {
    const back = '/img/cards/cardback.png';
    const face = '/img/cards/01001.png';
    const leaving = (extra) => card(100, 200, { el: { isConnected: false }, face, ...extra });
    const plan = (was, pile) =>
        planFlip({
            before: new Map([
                ['x', card(0, 0)],
                ['a', was]
            ]),
            after: new Map([['x', card(0, 0)]]),
            findPile: () => pile
        }).find((item) => item.type === 'ghost');

    it('turns facedown on its way into a hidden pile', function () {
        const ghost = plan(leaving({ source: 'play area' }), {
            source: 'draw deck',
            left: 800,
            top: 500,
            hidden: true
        });

        expect(ghost).toMatchObject({ turnTo: back, toSource: 'draw deck', returning: true });
    });

    it('keeps its face on its way into a pile that shows its cards', function () {
        const ghost = plan(leaving({ source: 'hand' }), {
            source: 'discard pile',
            left: 800,
            top: 500,
            hidden: false,
            face
        });

        expect(ghost.turnTo).toBeUndefined();
    });

    it('turns face up when a facedown card goes into a pile that shows its cards', function () {
        const ghost = plan(leaving({ source: 'play area', face: back }), {
            source: 'discard pile',
            left: 800,
            top: 500,
            hidden: false,
            face
        });

        expect(ghost.turnTo).toBe(face);
    });

    it('stands a kneeling card up as it goes into an upright pile, turning about its middle', function () {
        const kneeling = leaving({
            source: 'play area',
            rot: 90,
            width: 90,
            height: 64,
            slot: { left: 100, top: 200, width: 90, height: 64 }
        });
        const ghost = plan(kneeling, {
            source: 'draw deck',
            left: 800,
            top: 500,
            width: 64,
            height: 90,
            sideways: false,
            hidden: true
        });

        expect(ghost).toMatchObject({
            rotate: 90,
            dx: 832 - 145,
            dy: 545 - 232,
            origin: { x: 45, y: 32 }
        });
    });

    it('lays an upright card on its side as it goes into a sideways pile', function () {
        const ghost = plan(leaving({ source: 'play area' }), {
            source: 'dead pile',
            left: 800,
            top: 500,
            width: 90,
            height: 64,
            sideways: true,
            hidden: false,
            face
        });

        expect(ghost.rotate).toBe(-90);
    });

    it('leaves a plot as it lies when it goes into a sideways plot pile', function () {
        const plot = leaving({
            source: 'revealed plots',
            width: 90,
            height: 64,
            slot: { left: 100, top: 200, width: 90, height: 64 }
        });
        const ghost = plan(plot, {
            source: 'plot deck',
            left: 800,
            top: 500,
            width: 90,
            height: 64,
            sideways: true,
            hidden: true
        });

        expect(ghost.rotate).toBeUndefined();
        expect(ghost.turnTo).toBe(back);
    });

    it('shows a card that was being carried, which has no element left, from its face', function () {
        const faceNode = { carried: true };
        const carried = card(100, 200, { el: null, solo: true, source: 'hand', face, faceNode });
        const ghost = plan(carried, { source: 'draw deck', left: 800, top: 500, hidden: true });

        expect(ghost).toMatchObject({
            el: null,
            built: { uuid: 'a', faceNode, rot: 0 },
            turnTo: back
        });
    });

    it('does nothing for a carried card that has no face to show', function () {
        const carried = card(100, 200, { el: null, solo: true, source: 'hand' });

        expect(plan(carried, { source: 'draw deck', left: 800, top: 500 })).toBeUndefined();
    });
});

describe('a card coming out of a deck', function () {
    const face = '/img/cards/01001.png';

    it('turns to the angle it lands at when it arrives kneeling', function () {
        const decks = new Map([['alice', { left: 900, top: 500, width: 64, height: 90 }]]);
        const before = new Map([['x', card(0, 0)]]);
        const after = new Map([
            ['x', card(0, 0)],
            [
                'n',
                card(100, 200, {
                    source: 'play area',
                    from: 'alice',
                    face,
                    rot: 90,
                    width: 90,
                    height: 64,
                    slot: { left: 100, top: 200, width: 90, height: 64 }
                })
            ]
        ]);

        const arrival = planFlip({ before, after, decks }).find((item) => item.uuid === 'n');

        expect(arrival).toMatchObject({
            rotate: -90,
            dx: 932 - 145,
            dy: 545 - 232,
            origin: { x: 45, y: 32 }
        });
    });
});

describe('turnAxis', function () {
    it('turns an upright card over sideways', function () {
        expect(turnAxis({ width: 64, height: 90 })).toBe('Y');
    });

    it('turns a card that is wider than tall, like a plot, top over bottom', function () {
        expect(turnAxis({ width: 90, height: 64 })).toBe('X');
    });
});

describe('a facedown plot dragged onto the used plots', function () {
    const back = '/img/cards/cardback.png';
    const face = '/img/cards/01001.png';
    const sideways = { left: 100, top: 200, width: 90, height: 64 };

    it('is turned over but not turned round, as both ends lie sideways', function () {
        const carried = card(100, 200, {
            el: null,
            solo: true,
            source: 'plot deck',
            rot: 90,
            face: back,
            width: 90,
            height: 64,
            slot: sideways
        });
        const landed = card(400, 200, {
            source: 'revealed plots',
            rot: 0,
            face,
            width: 90,
            height: 64,
            slot: { ...sideways, left: 400 },
            under: true,
            underOf: 'top'
        });
        const top = card(400, 200, { source: 'revealed plots', slot: { ...sideways, left: 400 } });

        const [item] = planFlip({
            before: new Map([
                ['top', top],
                ['p', carried]
            ]),
            after: new Map([
                ['top', top],
                ['p', landed]
            ])
        });

        expect(item).toMatchObject({ type: 'move', rotate: 0, turnFrom: back, under: true });
        expect(item.origin).toBeUndefined();
    });

    it('flies above the board when the card on top of it is arriving as well', function () {
        const arriving = (uuid, extra) =>
            card(400, 200, { source: 'discard pile', ...extra, uuid });
        const plan = planFlip({
            before: new Map([
                ['a', card(0, 0, { source: 'hand' })],
                ['b', card(70, 0, { source: 'hand' })]
            ]),
            after: new Map([
                ['a', arriving('a')],
                ['b', arriving('b', { under: true, underOf: 'a' })]
            ])
        });

        expect(plan.find((item) => item.uuid === 'b').under).toBeUndefined();
    });

    it('stays under the top card of the pile all the way', function () {
        const item = { type: 'move', dx: 10, dy: 0, rotate: 0, travel: true, under: true };

        expect(keyframesFor(item).every((frame) => frame.zIndex === 'auto')).toBe(true);
        expect(landingFrames(item)).toBeNull();
    });
});

describe('a card leaving or entering a pile under its top card', function () {
    const sideways = { left: 100, top: 200, width: 90, height: 64 };
    const ghostFor = (was, pile) =>
        planFlip({
            before: new Map([
                ['x', card(0, 0)],
                ['a', was]
            ]),
            after: new Map([['x', card(0, 0)]]),
            findPile: () => pile
        }).find((item) => item.type === 'ghost');
    const leaving = (extra) =>
        card(100, 200, {
            el: { isConnected: false },
            source: 'revealed plots',
            slot: sideways,
            ...extra
        });
    const pile = { source: 'plot deck', left: 800, top: 500, hidden: true };

    it('flies behind the cards on the board when it was under the top card of its pile', function () {
        expect(ghostFor(leaving({ under: true }), pile).behind).toBe(true);
    });

    it('flies behind the cards on the board when it goes into a pile with a card on top', function () {
        expect(ghostFor(leaving(), { ...pile, covered: true }).behind).toBe(true);
    });

    it('flies above the board otherwise', function () {
        expect(ghostFor(leaving(), pile).behind).toBe(false);
    });
});

describe('arriving on a pile one card at a time', function () {
    const pileEl = { id: 'dead pile' };
    const gone = (left, extra = {}) =>
        card(left, 0, { source: 'play area', el: { isConnected: false }, ...extra });
    const pileAt = (depths) => (uuid) =>
        uuid in depths
            ? { source: 'dead pile', left: 800, top: 500, pileEl, depth: depths[uuid] }
            : null;

    it('lands the card under the top before the top, wherever they started', function () {
        const before = new Map([
            ['top', card(0, 0, { source: 'play area' })],
            ['under', card(200, 0, { source: 'play area' })]
        ]);
        const after = new Map([
            ['top', card(800, 500, { source: 'dead pile' })],
            ['under', card(800, 500, { source: 'dead pile' })]
        ]);

        const scheduled = scheduleFlip(
            planFlip({ before, after, findPile: pileAt({ top: 0, under: 1 }) })
        );
        const order = [...scheduled].sort((a, b) => a.delay - b.delay);

        expect(order.map((item) => item.uuid)).toEqual(['under', 'top']);
    });

    it('keeps the old top card on the pile until the first card lands on it', function () {
        const before = new Map([
            ['old', card(800, 500, { source: 'dead pile', faceNode: {} })],
            ['top', card(0, 0, { source: 'play area' })],
            ['under', card(200, 0, { source: 'play area' })]
        ]);
        before.get('old').el = { isConnected: false };
        const after = new Map([
            ['top', card(800, 500, { source: 'dead pile' })],
            ['under', card(800, 500, { source: 'dead pile' })]
        ]);

        const scheduled = scheduleFlip(
            planFlip({ before, after, findPile: pileAt({ top: 0, under: 1, old: 2 }) })
        );
        const stay = scheduled.find((item) => item.type === 'stay');
        const first = scheduled.find((item) => item.uuid === 'under');

        expect(stay).toMatchObject({ pileEl, now: { left: 800, top: 500 } });
        expect(stay.keep).toBe(first.delay + slapConfig.move);
    });

    it('drops the old top card when nothing lands on its pile', function () {
        const before = new Map([['old', card(800, 500, { source: 'dead pile' })]]);
        before.get('old').el = { isConnected: false };

        const scheduled = scheduleFlip(
            planFlip({ before, after: new Map(), findPile: pileAt({ old: 1 }) })
        );

        expect(scheduled).toEqual([]);
    });

    it('keeps each card that lands until the next one covers it', function () {
        const before = new Map([
            ['deep', gone(0)],
            ['under', card(100, 0, { source: 'play area' })],
            ['top', card(200, 0, { source: 'play area' })]
        ]);
        const after = new Map([
            ['under', card(800, 500, { source: 'dead pile' })],
            ['top', card(800, 500, { source: 'dead pile' })]
        ]);

        const scheduled = scheduleFlip(
            planFlip({ before, after, findPile: pileAt({ deep: 2, under: 1, top: 0 }) })
        );
        const ghost = scheduled.find((item) => item.type === 'ghost');
        const next = scheduled.find((item) => item.uuid === 'under');

        expect(ghost.keep).toBe(next.delay + slapConfig.move);
        expect(scheduled.find((item) => item.uuid === 'top').keep).toBeUndefined();
    });

    it('flies a card that left a draw deck from that deck, even to a pile that does not know it', function () {
        const deck = { left: 600, top: 500, width: 64, height: 90 };
        const before = new Map([['x', card(0, 0, { source: 'play area' })]]);
        const after = new Map([
            ['x', card(0, 0, { source: 'play area' })],
            ['drawn', card(800, 500, { source: 'dead pile' })]
        ]);

        const [move] = planFlip({
            before,
            after,
            decks: new Map([['Rival', deck]]),
            deckLeft: new Map([['drawn', 'Rival']])
        });

        expect(move).toMatchObject({ type: 'move', uuid: 'drawn', dx: -200, dy: 0 });
    });
});
