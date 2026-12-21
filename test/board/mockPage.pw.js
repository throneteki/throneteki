import { expect, test } from '@playwright/test';

test('a card whose image is slow shows its text preview, as in a game', async ({ page }) => {
    await page.route(/\/img\/cards\/(?!cardback)/, () => {});
    await page.goto('/play?mock=2');
    await page.getByLabel('Kind of action').selectOption('Your cards');
    await page.locator('[data-action="draw"]').click();
    await page.waitForTimeout(6000);

    const faces = await page.evaluate(() =>
        [...document.querySelectorAll('[data-card-face]')]
            .filter((face) => face.querySelector('img')?.naturalWidth === 0)
            .map((face) => face.textContent)
    );

    expect(faces.length).toBeGreaterThan(0);
    expect(faces.filter((text) => !text.includes('LOADING'))).toEqual([]);
});
