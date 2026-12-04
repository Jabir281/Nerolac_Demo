import { expect, test } from '@playwright/test';

test('mobile touch distinguishes the collapsed grip, expanded pill and read-only chat window', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const requests: string[] = [];
    page.on('request', request => {
      if (request.url().includes('/api/chat')) requests.push(request.url());
    });
    await page.goto('/');
    const launcher = page.locator('.studio-chat-launcher-mobile');
    const expand = page.getByRole('button', { name: 'Expand chat launcher' });
    const collapse = page.getByRole('button', { name: 'Collapse chat launcher' });
    const prompt = page.getByRole('button', { name: 'Ask me anything...' });
    const chat = page.getByRole('dialog', { name: 'Nerolac chat' });
    const minimise = chat.getByRole('button', { name: 'Minimise chat' });
    const notice = chat.getByRole('status');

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
    await expect(chat).toBeHidden();

    await prompt.tap();
    await expect(chat).toBeVisible();
    await expect(prompt).toBeHidden();
    await expect(minimise).toBeFocused();
    await expect(notice).toContainText('Live chat is temporarily unavailable');
    await expect(chat.getByRole('textbox')).toBeVisible();
    await expect(chat.getByRole('button', { name: 'Send message' })).toBeVisible();
    await chat.getByRole('textbox').fill('ঘরের জন্য কোন রং ভালো?');
    await chat.getByRole('textbox').press('Enter');
    await expect(notice).toContainText('Live chat is temporarily unavailable');
    expect(requests).toEqual([]);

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
    const bounds = (await chat.boundingBox())!;
    expect(bounds.y).toBeGreaterThanOrEqual(64);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(328);
    expect(bounds.x).toBeGreaterThanOrEqual(8);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(382);
    const composer = (await chat.getByRole('textbox').boundingBox())!;
    expect(composer.y + composer.height).toBeLessThan(bounds.y + bounds.height);

    await minimise.tap();
    await expect(prompt).toBeVisible();
    await expect(chat).toBeHidden();
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await prompt.tap();
    await minimise.press('Escape');
    await expect(prompt).toBeFocused();
    await collapse.tap();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
    await expect(prompt).toBeHidden();
    await expect(launcher).toHaveCSS('width', '48px');
  } finally {
    await context.close();
  }
});

test('desktop and the 768px breakpoint keep the existing launcher dimensions and navigation', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/api/chat')) requests.push(request.url());
  });
  await page.goto('/');
  const launcher = page.getByRole('button', { name: 'Ask me anything...' });
  const shell = page.locator('.studio-chat-launcher');
  await expect(launcher.getByText('Ask me anything...')).toBeVisible();
  await expect(launcher.locator('svg:visible')).toHaveCount(2);
  await expect(shell).toHaveCSS('width', '218px');
  await launcher.click();
  const chat = page.getByRole('dialog', { name: 'Nerolac chat' });
  await expect(chat).toBeVisible();
  await expect(chat.getByRole('status')).toContainText('Live chat is temporarily unavailable');
  await expect(chat.getByRole('textbox')).toBeVisible();
  await expect(chat.getByRole('button', { name: 'Send message' })).toBeVisible();
  await chat.getByRole('textbox').fill('Hello');
  await chat.getByRole('textbox').press('Enter');
  expect(requests).toEqual([]);
  await chat.getByRole('button', { name: 'Minimise chat' }).press('Escape');
  await expect(chat).toBeHidden();
  await expect(launcher.getByText('Ask me anything...')).toBeVisible();
  await expect(shell).toHaveCSS('width', '218px');
  const before = (await shell.boundingBox())!;
  await launcher.press('ArrowLeft');
  expect((await shell.boundingBox())!.x).toBeCloseTo(before.x - 20);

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
