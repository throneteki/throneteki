import { expect, test } from '@playwright/test';
import { cardOnBoard, openBoard } from './helpers/board.js';

test('the board shows a real game and sends its clicks to the engine', async ({ page }) => {
    const { run, settle } = await openBoard(page, {
        phase: 'marshal',
        player1: { hand: ['Winterfell Steward'] }
    });
    const steward = await run(function () {
        return this.winterfellSteward.uuid;
    });

    await expect(cardOnBoard(page, steward)).toBeVisible();

    await cardOnBoard(page, steward).click();
    await settle();

    expect(
        await run(function () {
            return this.winterfellSteward.location;
        })
    ).toBe('play area');
    await expect(cardOnBoard(page, steward)).toHaveAttribute('data-flip-source', 'play area');
});
