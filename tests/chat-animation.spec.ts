import { expect, test, type Locator } from '@playwright/test';

async function geometry(shell: Locator) {
  return shell.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const css = getComputedStyle(element);
    return { width: bounds.width, height: bounds.height, right: bounds.right, bottom: bounds.bottom,
      radius: parseFloat(css.borderTopLeftRadius) };
  });
}

async function armMorph(shell: Locator) {
  // Pause the transitions as soon as React commits the new state, before the sampler can be delayed.
  await shell.evaluate(element => {
    const observer = new MutationObserver(() => {
      void element.getBoundingClientRect();
      for (const animation of element.getAnimations({ subtree: true })) {
        if (animation instanceof CSSTransition) animation.pause();
      }
      observer.disconnect();
    });
    observer.observe(element, { attributes: true, attributeFilter: ['data-state'] });
  });
}

async function sampleMorph(shell: Locator, ms: number) {
  return shell.evaluate(async (element, time) => {
    // Wait for a paused transition to appear, then freeze every transition at one point in its timeline.
    const deadline = performance.now() + 2000;
    let animations = element.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition);
    while (!animations.length && performance.now() < deadline) {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      animations = element.getAnimations({ subtree: true }).filter(animation => animation instanceof CSSTransition);
    }
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = time;
    }
    const bounds = element.getBoundingClientRect();
    const css = getComputedStyle(element);
    const controls = element.querySelector('.studio-chat-launcher-content')!;
    const dialog = element.querySelector('.studio-chat-panel')!;
    return {
      properties: animations
        .filter(animation => animation.effect instanceof KeyframeEffect && animation.effect.target === element)
        .map(animation => animation.transitionProperty),
      fixed: [element, ...element.querySelectorAll('*')].filter(node => getComputedStyle(node).position === 'fixed').length,
      withinShell: element.contains(controls) && element.contains(dialog),
      right: bounds.right, bottom: bounds.bottom, width: bounds.width, height: bounds.height,
      radius: parseFloat(css.borderTopLeftRadius),
    };
  }, ms);
}

async function finishMorph(shell: Locator) {
  await shell.evaluate(element => {
    for (const animation of element.getAnimations({ subtree: true })) {
      if (animation instanceof CSSTransition) animation.finish();
    }
  });
}

test('desktop morphs one shell around its bottom-right corner and reverses during rapid interaction', async ({ page }) => {
  await page.goto('/');
  const shell = page.locator('.studio-chat-launcher');
  const prompt = page.getByRole('button', { name: 'Ask me anything...' });
  const dialog = page.getByRole('dialog', { name: 'Nerolac chat' });
  const closed = await geometry(shell);
  await expect(shell).toHaveCSS('transition-duration', '0.4s, 0.4s, 0.4s, 0.4s, 0.4s');
  await armMorph(shell);
  await prompt.click();
  const opening = await sampleMorph(shell, 105);
  expect(opening.properties).toEqual(expect.arrayContaining(['width', 'height', 'border-top-left-radius']));
  expect(opening.fixed).toBe(1);
  expect(opening.withinShell).toBe(true);
  expect(opening.width).toBeGreaterThan(closed.width);
  expect(opening.width).toBeLessThan(360);
  expect(opening.height).toBeGreaterThan(closed.height);
  expect(opening.height).toBeLessThan(480);
  expect(opening.radius).toBeGreaterThan(16);
  expect(opening.radius).toBeLessThan(closed.radius);
  expect(opening.right).toBeCloseTo(closed.right);
  expect(opening.bottom).toBeCloseTo(closed.bottom);

  // Retarget while expansion is partway through, then reopen before the pill settles.
  await armMorph(shell);
  await dialog.getByRole('button', { name: 'Minimise chat' }).evaluate((button: HTMLButtonElement) => button.click());
  const closing = await sampleMorph(shell, 35);
  expect(closing.width).toBeLessThan(opening.width);
  expect(closing.width).toBeGreaterThan(closed.width);
  expect(closing.right).toBeCloseTo(closed.right);
  expect(closing.bottom).toBeCloseTo(closed.bottom);
  await armMorph(shell);
  await prompt.evaluate((button: HTMLButtonElement) => button.click());
  await finishMorph(shell);
  await expect(shell).toHaveCSS('width', '360px');
  await expect(shell).toHaveCSS('border-radius', '16px');
  await expect(dialog).toBeVisible();
  await expect(prompt).toBeHidden();

  const open = await geometry(shell);
  await armMorph(shell);
  await dialog.getByRole('button', { name: 'Minimise chat' }).press('Escape');
  const reverse = await sampleMorph(shell, 100);
  expect(reverse.height).toBeLessThan(open.height);
  expect(reverse.height).toBeGreaterThan(closed.height);
  expect(reverse.right).toBeCloseTo(closed.right);
  expect(reverse.bottom).toBeCloseTo(closed.bottom);
  await finishMorph(shell);
  await expect(prompt).toBeFocused();
  await expect.poll(() => geometry(shell)).toEqual(closed);
});

test('touch grip, pill and chat keep one anchor, including on the return to six dots', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto('/');
    const shell = page.locator('.studio-chat-launcher');
    const grip = page.getByRole('button', { name: 'Expand chat launcher' });
    const pill = page.getByRole('button', { name: 'Ask me anything...' });
    const chat = page.getByRole('dialog', { name: 'Nerolac chat' });
    const collapsed = await geometry(shell);
    await armMorph(shell);
    await grip.tap();
    const expanding = await sampleMorph(shell, 85);
    expect(expanding.width).toBeGreaterThan(collapsed.width);
    expect(expanding.width).toBeLessThan(218);
    expect(expanding.right).toBeCloseTo(collapsed.right);
    expect(expanding.bottom).toBeCloseTo(collapsed.bottom);
    await finishMorph(shell);
    await expect(shell).toHaveCSS('width', '218px');
    await armMorph(shell);
    await pill.tap();
    const opening = await sampleMorph(shell, 85);
    expect(opening.width).toBeGreaterThan(218);
    expect(opening.height).toBeGreaterThan(48);
    expect(opening.right).toBeCloseTo(collapsed.right);
    expect(opening.bottom).toBeCloseTo(collapsed.bottom);
    expect(opening.fixed).toBe(1);
    await finishMorph(shell);
    await chat.getByRole('button', { name: 'Minimise chat' }).tap();
    await expect(shell).toHaveCSS('width', '218px');
    await armMorph(shell);
    await page.getByRole('button', { name: 'Collapse chat launcher' }).tap();
    const shrinking = await sampleMorph(shell, 85);
    expect(shrinking.width).toBeGreaterThan(collapsed.width);
    expect(shrinking.width).toBeLessThan(218);
    await finishMorph(shell);
    await expect.poll(() => geometry(shell)).toEqual(collapsed);
    await expect(grip).toBeVisible();
  } finally {
    await context.close();
  }
});

test('reduced motion changes geometry immediately and keeps a corner-dragged chat inside the viewport', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('nerolac.chat-launcher.position', JSON.stringify({ x: 8, y: 8 })));
  await page.goto('/');
  const shell = page.locator('.studio-chat-launcher');
  const prompt = page.getByRole('button', { name: 'Ask me anything...' });
  const closed = await geometry(shell);
  expect(closed.right - closed.width).toBeCloseTo(8);
  expect(closed.bottom - closed.height).toBeCloseTo(8);
  await prompt.click();
  await expect(shell).toHaveCSS('transition-duration', '0s');
  const open = await geometry(shell);
  expect(open.right - open.width).toBeGreaterThanOrEqual(8);
  expect(open.bottom - open.height).toBeGreaterThanOrEqual(8);
  expect(open.width).toBeGreaterThanOrEqual(288);
  expect(open.height).toBeGreaterThanOrEqual(260);
  await page.getByRole('button', { name: 'Minimise chat' }).click();
  await expect.poll(() => geometry(shell)).toEqual(closed);
});
