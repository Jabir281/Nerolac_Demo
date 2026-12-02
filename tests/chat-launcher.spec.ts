import { expect, test } from '@playwright/test';

test('mobile touch distinguishes the collapsed grip, expanded pill and chat status', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('/');
    const launcher = page.locator('.studio-chat-launcher-mobile');
    const expand = page.getByRole('button', { name: 'Expand chat launcher' });
    const collapse = page.getByRole('button', { name: 'Collapse chat launcher' });
    const prompt = page.getByRole('button', { name: 'Ask me anything...' });
    const close = page.getByRole('button', { name: 'Close chat' });
    const status = page.getByRole('status');
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect(prompt).toBeHidden();
    await expect(launcher.locator('svg:visible')).toHaveCount(1);

    const grip = (await launcher.boundingBox())!;
    expect(grip.width).toBe(48);
    const client = await context.newCDPSession(page);
    const point = { x: grip.x + 24, y: grip.y + 24 };
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: point.x - 90, y: point.y - 70 }],
    });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect((await launcher.boundingBox())!.x).toBeLessThan(grip.x - 50);

    await expand.tap();
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await expect(prompt).toBeVisible();
    await expect(launcher).toHaveCSS('width', '218px');
    await expect(launcher).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(prompt).toHaveCSS('font-size', '14px');
    await expect(prompt.locator('svg')).toHaveCSS('color', 'rgb(228, 0, 70)');
    await expect(status).toBeEmpty();
    await expect(close).toBeHidden();
    await prompt.tap();
    await expect(close).toHaveText('Chat is unavailable');
    await expect(status).toHaveText('Chat is unavailable');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(launcher).toHaveCSS('transition-duration', '0s');
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      // Simulate the visible viewport after the software keyboard opens and the page pans.
      Object.defineProperties(viewport, {
        height: { value: 280 },
        offsetTop: { value: 56 },
      });
      viewport.dispatchEvent(new Event('resize'));
    });
    const bounds = (await launcher.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(64);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(328);
    expect(bounds.x).toBeGreaterThanOrEqual(8);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(382);

    await close.tap();
    await expect(prompt).toBeVisible();
    await expect(status).toBeEmpty();
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await prompt.tap();
    await close.press('Escape');
    await expect(prompt).toBeFocused();
    await collapse.tap();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect(prompt).toBeHidden();
    await expect(launcher).toHaveCSS('width', '48px');
  } finally {
    await context.close();
  }
});

test('desktop and the 768px breakpoint keep the existing launcher and status', async ({ page }) => {
  await page.goto('/');
  const launcher = page.getByRole('button', { name: 'Ask me anything...' });
  await expect(launcher.getByText('Ask me anything...')).toBeVisible();
  await expect(launcher.locator('svg:visible')).toHaveCount(2);
  expect((await launcher.boundingBox())!.width).toBe(218);
  await launcher.click();
  await expect(launcher.getByText('Chat is unavailable')).toBeVisible();
  await launcher.press('Escape');
  await expect(launcher.getByText('Ask me anything...')).toBeVisible();
  const before = (await launcher.boundingBox())!;
  await launcher.press('ArrowLeft');
  expect((await launcher.boundingBox())!.x).toBeCloseTo(before.x - 20);

  await page.setViewportSize({ width: 767, height: 800 });
  const mobileLauncher = page.getByRole('button', { name: 'Expand chat launcher' });
  await mobileLauncher.click();
  await expect(page.getByRole('button', { name: 'Collapse chat launcher' })).toBeVisible();
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(launcher.getByText('Ask me anything...')).toBeVisible();
  await expect(mobileLauncher).toBeHidden();
  await page.setViewportSize({ width: 767, height: 800 });
  await expect(mobileLauncher).toHaveAttribute('aria-expanded', 'false');
});
