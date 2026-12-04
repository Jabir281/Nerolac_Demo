import { expect, test } from '@playwright/test';

test('mobile touch distinguishes the collapsed grip, expanded pill and open chat', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    const mobileReply = `${'A warm white works well with this room.\n'.repeat(20)}Choose a Nerolac shade.`;
    await page.route('**/api/chat/session', route => route.fulfill({ json: { session: 'mobile-test-session' } }));
    await page.route('**/api/chat/message', route => route.fulfill({
      json: { reply: mobileReply, ui: null, humanTakeover: false, botSuppressed: false, escalated: false, resolved: false },
    }));
    await page.goto('/');
    const launcher = page.locator('.studio-chat-launcher-mobile');
    const expand = page.getByRole('button', { name: 'Expand chat launcher' });
    const collapse = page.getByRole('button', { name: 'Collapse chat launcher' });
    const prompt = page.getByRole('button', { name: 'Ask me anything...' });
    const chat = page.getByRole('dialog', { name: 'Nerolac chat' });
    const minimise = chat.getByRole('button', { name: 'Minimise chat' });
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
    await chat.getByRole('textbox').fill('ঘরের জন্য কোন রং ভালো?');
    await chat.getByRole('button', { name: 'Send message' }).tap();
    const transcript = chat.getByRole('log', { name: 'Conversation' });
    await expect(transcript.getByText(/Choose a Nerolac shade/)).toBeVisible();
    await expect.poll(() => transcript.evaluate(element => ({
      scrolls: element.scrollHeight > element.clientHeight,
      atBottom: element.scrollHeight - element.clientHeight - element.scrollTop < 2,
    }))).toEqual({ scrolls: true, atBottom: true });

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
  await page.goto('/');
  const launcher = page.getByRole('button', { name: 'Ask me anything...' });
  const shell = page.locator('.studio-chat-launcher');
  await expect(launcher.getByText('Ask me anything...')).toBeVisible();
  await expect(launcher.locator('svg:visible')).toHaveCount(2);
  await expect(shell).toHaveCSS('width', '218px');
  await launcher.click();
  const chat = page.getByRole('dialog', { name: 'Nerolac chat' });
  await expect(chat).toBeVisible();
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
