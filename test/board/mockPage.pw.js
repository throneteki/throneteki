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

test('a slow card fades to its text preview, then drops its placeholder', async ({ page }) => {
    await page.route(/\/img\/cards\/(?!cardback)/, () => {});
    await page.goto('/play?mock=2');

    const fading = await page.waitForFunction(
        () =>
            [...document.querySelectorAll('[data-card-face]')].some(
                (face) =>
                    face.textContent.includes('LOADING') &&
                    face
                        .getAnimations({ subtree: true })
                        .some((animation) => animation.transitionProperty === 'opacity')
            ),
        null,
        { polling: 'raf', timeout: 8000 }
    );
    expect(await fading.jsonValue()).toBe(true);

    await page.waitForTimeout(1000);
    const placeholders = await page.evaluate(
        () =>
            [...document.querySelectorAll('[data-card-face]')].filter(
                (face) =>
                    face.textContent.includes('LOADING') &&
                    face.querySelector('[data-card-skeleton]')
            ).length
    );
    expect(placeholders).toBe(0);
});

test('a faction card whose image is slow shows its faction', async ({ page }) => {
    await page.route(/\/img\/factions\//, (route) =>
        route.request().resourceType() === 'image' ? undefined : route.continue()
    );
    await page.goto('/play?mock=2', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);

    const factions = await page.evaluate(() =>
        [...document.querySelectorAll('[data-card-face]')]
            .filter((face) => face.querySelector('img')?.src.includes('/factions/'))
            .map((face) => face.textContent)
    );

    expect(factions.length).toBeGreaterThan(0);
    for (const text of factions) {
        expect(text).toMatch(/^(House|The)\S.*Faction card$/);
    }
});
