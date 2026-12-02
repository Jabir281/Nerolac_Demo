import { expect, test } from '@playwright/test';

test('mobile touch opens and minimises chat, while dragging moves the grip', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('/');
    const launcher = page.getByRole('button', { name: 'Open chat' });
    const panel = page.getByRole('region', { name: 'Chat' });
    const minimise = panel.getByRole('button', { name: 'Minimise chat' });
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    await expect(launcher.getByText('Ask me anything...')).toBeHidden();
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
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    expect((await launcher.boundingBox())!.x).toBeLessThan(grip.x - 50);

    await launcher.tap();
    await expect(panel.getByRole('status')).toHaveText('Chat is unavailable');
    await expect(minimise).toBeFocused();

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(panel).toHaveCSS('transition-duration', '0s');
    await page.evaluate(() => {
      const viewport = window.visualViewport!;
      // Simulate the visible viewport after the software keyboard opens and the page pans.
      Object.defineProperties(viewport, {
        height: { value: 280 },
        offsetTop: { value: 56 },
      });
      viewport.dispatchEvent(new Event('resize'));
    });
    const bounds = (await panel.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(68);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(324);
    expect(bounds.x).toBeGreaterThanOrEqual(12);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(378);

    await minimise.tap();
    await expect(panel).toBeHidden();
    await expect(launcher).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    await launcher.tap();
    await page.keyboard.press('Escape');
    await expect(launcher).toBeFocused();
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
  const mobileLauncher = page.getByRole('button', { name: 'Open chat' });
  await mobileLauncher.click();
  await expect(page.getByRole('region', { name: 'Chat' })).toBeVisible();
  await page.setViewportSize({ width: 768, height: 800 });
  await expect(launcher.getByText('Ask me anything...')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Chat' })).toBeHidden();
});
