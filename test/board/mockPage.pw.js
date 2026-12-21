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

test("a faction card's preview has its faction's border", async ({ page }) => {
    await page.route(/\/img\/factions\//, (route) =>
        route.request().resourceType() === 'image' ? undefined : route.continue()
    );
    await page.goto('/play?mock=2', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);

    const borders = await page.evaluate(() =>
        [...document.querySelectorAll('[data-card-face]')]
            .filter((face) => face.querySelector('img')?.src.includes('/factions/'))
            .map((face) =>
                [...face.querySelectorAll('*')]
                    .map((element) => getComputedStyle(element))
                    .filter((style) => style.borderTopWidth !== '0px')
                    .map((style) => style.borderTopColor)
                    .filter((color) => !['rgb(255, 255, 255)', 'rgba(0, 0, 0, 0)'].includes(color))
            )
    );

    expect(borders.length).toBeGreaterThan(0);
    for (const colours of borders) {
        expect(colours).not.toEqual([]);
    }
});

const hoverLayer = (page) =>
    page.evaluate(() =>
        [...document.querySelectorAll('body > div.fixed.z-450')].map((layer) => ({
            opacity: getComputedStyle(layer.firstElementChild).opacity,
            text: layer.textContent
        }))
    );

const hoverCard = async (page) => {
    const box = await page.locator('[data-flip-source="play area"]').first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
};

test('hovering a card whose image failed shows its text preview', async ({ page }) => {
    await page.route(/\/img\/cards\/(?!cardback)/, (route) => route.abort());
    await page.goto('/play?mock=2&panel=0');
    await hoverCard(page);
    await page.waitForTimeout(1000);

    const [layer] = await hoverLayer(page);
    expect(layer.opacity).toBe('1');
    expect(layer.text).toContain('FAILED');
    expect(layer.text.replace(/Image|FAILED|to load/g, '').trim()).not.toBe('');
});

test('hovering a card whose image is slow shows its text preview at once', async ({ page }) => {
    await page.route(/\/img\/cards\/(?!cardback)/, () => {});
    await page.goto('/play?mock=2&panel=0', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    await hoverCard(page);
    await page.waitForTimeout(1000);

    const [layer] = await hoverLayer(page);
    expect(layer.opacity).toBe('1');
    expect(layer.text).toContain('LOADING');
    expect(layer.text.replace(/Image|LOADING|slowly/g, '').trim()).not.toBe('');
});

test('moving the hover from one slow card straight to another shows its preview', async ({
    page
}) => {
    await page.route(/\/img\/cards\/(?!cardback)/, () => {});
    await page.goto('/play?mock=2&panel=0', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    const cards = page.locator('[data-flip-source="play area"]');
    const first = await cards.nth(0).boundingBox();
    const second = await cards.nth(1).boundingBox();

    await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
    await page.waitForTimeout(500);
    await page.mouse.move(second.x + second.width / 2, second.y + second.height / 2, {
        steps: 1
    });
    await page.waitForTimeout(1000);

    const [layer] = await hoverLayer(page);
    expect(layer.opacity).toBe('1');
    expect(layer.text).toContain('LOADING');
});
