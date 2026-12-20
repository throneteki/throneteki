import { expect, test } from '@playwright/test';
import { openBoard } from './helpers/board.js';

const cardScaleWith = async (page, setup) => {
    await openBoard(page, { phase: 'marshal', ...setup });
    return page.evaluate(() =>
        Number(document.documentElement.style.getPropertyValue('--card-scale'))
    );
};

const sameSizeFor = async (page, context, plain, busy) => {
    const few = await cardScaleWith(page, plain);
    const busier = await context.newPage();
    await busier.setViewportSize(page.viewportSize());
    const many = await cardScaleWith(busier, busy);

    expect(few).toBeGreaterThan(0);
    expect(many).toBe(few);
};

const copies = (name, count) => Array.from({ length: count }, () => name);

test.describe('card size', () => {
    test('a board made wide by many locations does not shrink the cards', async ({
        page,
        context
    }) => {
        await sameSizeFor(
            page,
            context,
            {
                player1: { inPlay: ['Winterfell Steward'] },
                player2: { inPlay: copies('Refurbished Hulk', 2) }
            },
            {
                player1: { inPlay: ['Winterfell Steward'] },
                player2: { inPlay: copies('Refurbished Hulk', 30) }
            }
        );
    });

    test('attachments stacked under characters do not shrink the cards', async ({
        page,
        context
    }) => {
        await sameSizeFor(
            page,
            context,
            {
                player1: { inPlay: ['Winterfell Steward'] },
                player2: { inPlay: ['Tumblestone Knight'] }
            },
            {
                player1: {
                    inPlay: [
                        {
                            card: 'Winterfell Steward',
                            attachments: copies('Little Bird (Core)', 6)
                        }
                    ]
                },
                player2: {
                    inPlay: [
                        {
                            card: 'Tumblestone Knight',
                            attachments: copies('Little Bird (Core)', 6)
                        }
                    ]
                }
            }
        );
    });

    test('an opponent with cards in shadows does not grow the cards', async ({ page, context }) => {
        await page.setViewportSize({ width: 430, height: 932 });
        await sameSizeFor(
            page,
            context,
            {
                player1: { inPlay: ['Winterfell Steward'] },
                player2: { inPlay: ['Tumblestone Knight'] }
            },
            {
                player1: { inPlay: ['Winterfell Steward'] },
                player2: { inPlay: ['Tumblestone Knight'], shadows: ['Hedge Knight'] }
            }
        );
    });
});
