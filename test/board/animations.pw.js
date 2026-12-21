import { expect, test } from '@playwright/test';
import { cardOnBoard, openBoard } from './helpers/board.js';
import {
    arrivedAt,
    firstMove,
    framesAbove,
    jumpsOf,
    restIn,
    seenIn,
    traceDuring
} from './helpers/trace.js';

const handOf = function (key) {
    return this[key].player.hand.map((card) => card.uuid);
};

// Reveals both plots in the engine, so the board opens at the first player's choice
const revealPlots = (plot1 = 'Filler Plot', plot2 = 'Filler Plot') =>
    new Function(`
        this.player1.selectPlot('${plot1}');
        this.player2.selectPlot('${plot2}');
    `);

test.describe('drawn cards are not held back for their images', () => {
    test('a drawn card starts moving at once while its image is still loading', async ({
        page
    }) => {
        const { run, engine, sync } = await openBoard(
            page,
            {
                phase: 'plot',
                player1: {
                    hand: ['Winterfell Steward'],
                    drawDeck: ['Eddard Stark (Core)', 'Robb Stark (Core)']
                }
            },
            { before: revealPlots() }
        );
        await page.route(/\/img\/cards\/(?!cardback)/, async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 4000));
            await route.continue();
        });
        const before = await run(handOf, 'player1');

        const frames = await traceDuring(
            page,
            async () => {
                await engine.run(function () {
                    this.selectFirstPlayer(this.player1);
                });
                await sync();
            },
            { until: 2500 }
        );
        const drawn = (await run(handOf, 'player1')).filter((uuid) => !before.includes(uuid));

        expect(drawn).toHaveLength(2);
        expect(seenIn(frames, drawn[0])).toBe(true);
        expect(firstMove(frames, drawn[0])).not.toBeNull();
        expect(firstMove(frames, drawn[0])).toBeLessThan(800);
    });
});

test.describe('drawn cards land in order', () => {
    test('no card in hand jumps while a draw makes the hand squeeze', async ({ page }) => {
        const { run, engine, sync } = await openBoard(
            page,
            {
                phase: 'plot',
                player1: {
                    hand: [
                        'Winterfell Steward',
                        'Tumblestone Knight',
                        'Little Bird (Core)',
                        'Bodyguard'
                    ]
                }
            },
            { before: revealPlots() }
        );

        const frames = await traceDuring(
            page,
            async () => {
                await engine.run(function () {
                    this.selectFirstPlayer(this.player1);
                });
                await sync();
            },
            { until: 4000 }
        );
        const hand = await run(handOf, 'player1');

        expect(hand).toHaveLength(6);
        expect(hand.filter((uuid) => !seenIn(frames, uuid))).toEqual([]);
        const drawn = hand.slice(4);
        const starts = drawn.map((uuid) => firstMove(frames, uuid));
        expect(starts.every((start) => start !== null)).toBe(true);
        expect(starts[0]).toBeLessThan(starts[1]);
        const jumps = Object.fromEntries(
            hand.map((uuid) => [uuid, jumpsOf(frames, uuid)]).filter(([, found]) => found.length)
        );
        expect(jumps).toEqual({});
    });
});

test.describe('cards closing a gap', () => {
    test('wait for the cards that left the hand to reach their pile, then close up as fast as they moved', async ({
        page
    }) => {
        const { run, engine, sync } = await openBoard(page, {
            phase: 'marshal',
            player1: {
                hand: [
                    'Winterfell Steward',
                    'Tumblestone Knight',
                    'Hedge Knight',
                    'Bodyguard',
                    'Little Bird (Core)'
                ]
            }
        });
        const hand = await run(handOf, 'player1');
        const leaving = [hand[1], hand[3]];
        const staying = [hand[2], hand[4]];

        const frames = await traceDuring(
            page,
            async () => {
                await engine.run(function (uuids) {
                    for (const card of this.player1.player.hand.filter((each) =>
                        uuids.includes(each.uuid)
                    )) {
                        this.player1.player.discardCard(card);
                        this.game.continue();
                    }
                }, leaving);
                await sync();
            },
            { until: 3000 }
        );

        expect(
            await run(function (uuids) {
                return uuids.map(
                    (uuid) =>
                        this.player1.player.discardPile.find((card) => card.uuid === uuid) && true
                );
            }, leaving)
        ).toEqual([true, true]);
        const last = leaving.reduce((one, other) =>
            arrivedAt(frames, other) > arrivedAt(frames, one) ? other : one
        );
        const landed = arrivedAt(frames, last);
        const travel = landed - firstMove(frames, last);
        for (const uuid of staying) {
            expect(firstMove(frames, uuid)).toBeGreaterThanOrEqual(landed - 40);
            expect(
                Math.abs(arrivedAt(frames, uuid) - firstMove(frames, uuid) - travel)
            ).toBeLessThan(100);
            expect(jumpsOf(frames, uuid)).toEqual([]);
        }
    });
});

test.describe('the first setup hand', () => {
    test('is dealt from the deck rather than appearing in hand', async ({ page }) => {
        let frames;
        const { run } = await openBoard(
            page,
            {
                mulligan: [
                    'stark',
                    [
                        { name: 'Filler Plot', count: 7 },
                        { name: 'Winterfell Steward', count: 10 },
                        { name: 'Tumblestone Knight', count: 10 },
                        { name: 'Little Bird (Core)', count: 10 }
                    ]
                ]
            },
            {
                load: async (show) => {
                    frames = await traceDuring(
                        page,
                        async () => {
                            await show();
                            await page.getByRole('button', { name: 'Begin' }).click();
                        },
                        { until: 9000 }
                    );
                }
            }
        );
        const hand = await run(handOf, 'player1');

        expect(hand).toHaveLength(7);
        expect(hand.filter((uuid) => !seenIn(frames, uuid))).toEqual([]);
        const arrived = hand.filter((uuid) => firstMove(frames, uuid) !== null);
        expect(arrived).toEqual(hand);
        const jumps = Object.fromEntries(
            hand.map((uuid) => [uuid, jumpsOf(frames, uuid)]).filter(([, found]) => found.length)
        );
        expect(jumps).toEqual({});
    });

    test('is dealt as soon as the board has settled, without a fixed wait', async ({ page }) => {
        let frames;
        const { run } = await openBoard(
            page,
            {
                mulligan: [
                    'stark',
                    [
                        { name: 'Filler Plot', count: 7 },
                        { name: 'Winterfell Steward', count: 10 },
                        { name: 'Tumblestone Knight', count: 10 },
                        { name: 'Little Bird (Core)', count: 10 }
                    ]
                ]
            },
            {
                load: async (show) => {
                    frames = await traceDuring(
                        page,
                        async () => {
                            await show();
                            await page.evaluate(() =>
                                window.mockBoard.settings({ hud: { overlays: false } })
                            );
                        },
                        { until: 4000 }
                    );
                }
            }
        );
        const hand = await run(handOf, 'player1');
        const starts = hand.map((uuid) => firstMove(frames, uuid)).filter((at) => at !== null);

        expect(starts).toHaveLength(hand.length);
        expect(Math.min(...starts)).toBeLessThan(1400);
    });

    test('is not dealt again when the board changes layout', async ({ page }) => {
        const { run } = await openBoard(
            page,
            {
                mulligan: [
                    'stark',
                    [
                        { name: 'Filler Plot', count: 7 },
                        { name: 'Winterfell Steward', count: 10 },
                        { name: 'Tumblestone Knight', count: 10 },
                        { name: 'Little Bird (Core)', count: 10 }
                    ]
                ]
            },
            {
                load: async (show) => {
                    await show();
                    await page.getByRole('button', { name: 'Begin' }).click();
                }
            }
        );
        const hand = await run(handOf, 'player1');
        const showing = async () => {
            const visible = await Promise.all(
                hand.map((uuid) => cardOnBoard(page, uuid).isVisible())
            );
            return visible.filter(Boolean).length;
        };
        await expect.poll(showing, { timeout: 9000 }).toBe(hand.length);

        const { width, height } = page.viewportSize();
        await page.setViewportSize(width > 1000 ? { width: 700, height } : { width: 1400, height });
        await page.waitForTimeout(150);

        expect(await showing()).toBe(hand.length);
    });
});

test.describe('chained moves play in order', () => {
    test('a character discarded from play and then moved to the dead pile stops at the discard pile', async ({
        page
    }) => {
        const { run } = await openBoard(
            page,
            {
                phase: 'plot',
                player1: { inPlay: ['Dirk', 'Tumblestone Knight'] },
                player2: { plotDeck: ['Marched to the Wall'] }
            },
            {
                before: new Function(`
                    this.player1.selectPlot('Filler Plot');
                    this.player2.selectPlot('Marched to the Wall');
                    this.selectFirstPlayer(this.player1);
                `)
            }
        );
        const knight = await run(function () {
            return this.tumblestoneKnight.uuid;
        });

        const frames = await traceDuring(page, () => cardOnBoard(page, knight).click(), {
            until: 4000
        });

        expect(
            await run(function () {
                return this.tumblestoneKnight.location;
            })
        ).toBe('dead pile');
        expect(seenIn(frames, knight)).toBe(true);
        expect(restIn(frames, knight, 'discard pile')).toBeGreaterThanOrEqual(150);
        expect(jumpsOf(frames, knight)).toEqual([]);
    });
});

test.describe('attachments stay behind their character', () => {
    const cases = [
        {
            name: 'on your only character',
            attachment: 'Little Bird (Core)',
            player1: { inPlay: ['Winterfell Steward'] },
            target: 'winterfellSteward'
        },
        {
            name: 'on a character between others',
            attachment: 'Little Bird (Core)',
            player1: {
                inPlay: ['Tumblestone Knight', 'Winterfell Steward', 'Eddard Stark (Core)']
            },
            target: 'winterfellSteward'
        },
        {
            name: 'on a character that already has one',
            attachment: 'Milk of the Poppy',
            player1: {
                inPlay: [{ card: 'Winterfell Steward', attachments: ['Little Bird (Core)'] }]
            },
            target: 'winterfellSteward'
        },
        {
            name: 'on a kneeling character',
            attachment: 'Little Bird (Core)',
            player1: { inPlay: [{ card: 'Winterfell Steward', kneeling: true }] },
            target: 'winterfellSteward'
        },
        {
            name: "on an opponent's character",
            attachment: 'Milk of the Poppy',
            player1: { inPlay: ['Winterfell Steward'] },
            player2: { inPlay: ['Robb Stark (Core)'] },
            target: 'robbStark'
        }
    ];

    for (const { name, attachment, player1, player2 = {}, target } of cases) {
        test(`an attachment played by clicking is never drawn over its character, ${name}`, async ({
            page
        }) => {
            const { run, settle } = await openBoard(page, {
                phase: 'marshal',
                player1: { ...player1, hand: [attachment] },
                player2
            });
            const [card, host] = await run(
                new Function(
                    'target',
                    `return [this.player1.player.hand[0].uuid, this[target].uuid];`
                ),
                target
            );

            await cardOnBoard(page, card).click();
            await settle(1500);
            const frames = await traceDuring(page, () => cardOnBoard(page, host).click(), {
                pairs: [[card, host]],
                until: 3000
            });

            expect(
                await run(function () {
                    return this.player1.player.cardsInPlay
                        .flatMap((each) => each.attachments)
                        .concat(this.player2.player.cardsInPlay.flatMap((each) => each.attachments))
                        .map((each) => [each.uuid, each.parent.uuid]);
                })
            ).toContainEqual([card, host]);
            expect(seenIn(frames, card)).toBe(true);
            expect(frames.some((frame) => frame.above[`${card}|${host}`])).toBe(true);
            expect(framesAbove(frames, card, host)).toEqual([]);
        });
    }
});
