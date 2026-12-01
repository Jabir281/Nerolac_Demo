import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const evidence = path.resolve('qa/hover', process.env.HOVER_EVIDENCE_PHASE || 'after');
fs.mkdirSync(evidence, { recursive: true });
const rooms = [
  { id: 'living', name: 'Living Room', points: [[1150, 400], [250, 550]] },
  { id: 'bedroom', name: 'Bedroom', points: [[1000, 410], [620, 350]] },
  { id: 'dining', name: 'Dining Room', points: [[1400, 600], [70, 500]] },
];
const assignments = { 'wall-1': 'burnished-green', 'wall-2': 'royalty-blue' };

async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function recordFrame(page: Page) {
  await settle(page);
  await page.evaluate(() => {
    const c = document.querySelector('canvas')!;
    (window as any).__hoverBaseline = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  });
}
async function difference(page: Page) {
  await settle(page);
  return page.evaluate(() => {
    const c = document.querySelector('canvas')!;
    const current = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    const baseline: Uint8ClampedArray = (window as any).__hoverBaseline;
    let changedPixels = 0, maxChannelDelta = 0;
    for (let i = 0; i < current.length; i += 4) {
      let changed = false;
      for (let channel = 0; channel < 4; channel++) {
        const delta = Math.abs(current[i + channel] - baseline[i + channel]);
        changed ||= delta !== 0;
        maxChannelDelta = Math.max(maxChannelDelta, delta);
      }
      if (changed) changedPixels++;
    }
    return { changedPixels, maxChannelDelta };
  });
}
async function uiState(page: Page) {
  return {
    wall: await page.getByLabel('Selected wall').inputValue(),
    shade: await page.locator('.current-shade').innerText(),
    lighting: await page.locator('.lighting button[aria-pressed=true]').textContent(),
    savedLooks: await page.evaluate(() => localStorage.getItem('nerolac-looks-v1')),
  };
}
async function point(page: Page, xy: number[]) {
  return page.evaluate(([x, y]) => {
    const c = document.querySelector('canvas')!, r = c.getBoundingClientRect();
    return { x: r.x + Number(c.dataset.offsetX) + x * Number(c.dataset.scale), y: r.y + Number(c.dataset.offsetY) + y * Number(c.dataset.scale) };
  }, xy);
}
async function setup(page: Page, room: typeof rooms[number]) {
  const fixture = { id: 'hover-fixture', name: 'Hover fixture', roomId: room.id, shades: assignments, lighting: 'Afternoon', timestamp: '2026-11-22T00:00:00Z' };
  await page.addInitScript(look => localStorage.setItem('nerolac-looks-v1', JSON.stringify([look])), fixture);
  await page.goto('/visualiser');
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Saved Looks', exact: true }).click();
  await page.getByRole('button', { name: `Hover fixture ${room.name} · Afternoon` }).click();
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled();
  const guide = page.getByRole('button', { name: 'Dismiss wall guide' });
  if (await guide.isVisible()) await guide.click();
  await page.mouse.move(10, 10);
  await expect(page.locator('.toast')).toHaveCount(0);
  await page.getByRole('button',{name:'Edits',exact:true}).click();
  await settle(page);
}

for (const room of rooms) test(`${room.name}: hover and wall clicks preserve pixels, shades, lighting and saved looks`, async ({ page }) => {
  await setup(page, room);
  if (room.id === 'bedroom') {
    await expect(page.getByLabel('Selected wall').locator('option')).toHaveText(['Wall 1 · Picture wall', 'Wall 2 · Wardrobe-side']);
    // The descriptive labels refer to surrounding wall surfaces, not the objects.
    await page.getByLabel('Selected wall').selectOption('1');
    for (const object of [[900, 270], [300, 350]]) {
      const p = await point(page, object);
      await page.mouse.click(p.x, p.y);
      await expect(page.locator('canvas')).toHaveCSS('cursor', 'default');
      await expect(page.getByLabel('Selected wall')).toHaveValue('1');
    }
    await page.getByLabel('Selected wall').selectOption('0');
  }
  const measurements: unknown[] = [];
  for (const light of ['Afternoon', 'Morning', 'Evening', 'Night']) {
    await page.getByRole('button',{name:'Lighting',exact:true}).click();
    await page.getByRole('button', { name: light, exact: true }).click();
    await page.getByRole('button',{name:'Edits',exact:true}).click();
    await page.mouse.move(10, 10);
    await recordFrame(page);
    for (const [wallIndex, xy] of room.points.entries()) {
      const state = await uiState(page), p = await point(page, xy);
      const prefix = `${room.id}-wall-${wallIndex + 1}`;
      if (light === 'Afternoon') await page.screenshot({ path: path.join(evidence, `${prefix}-before-hover.png`) });
      await page.mouse.move(p.x, p.y);
      await expect(page.locator('canvas')).toHaveCSS('cursor', 'pointer');
      const during = await difference(page);
      if (light === 'Afternoon') await page.screenshot({ path: path.join(evidence, `${prefix}-during-hover.png`) });
      expect(await uiState(page)).toEqual(state);
      await page.mouse.move(10, 10);
      const after = await difference(page);
      if (light === 'Afternoon') await page.screenshot({ path: path.join(evidence, `${prefix}-after-hover.png`) });
      expect(await uiState(page)).toEqual(state);
      measurements.push({ light, wall: wallIndex + 1, during, after });
      fs.writeFileSync(path.join(evidence, `${room.id}-pixels.json`), JSON.stringify(measurements, null, 2));
      expect(during, `${room.name} wall ${wallIndex + 1} changed colour on hover (${light})`).toEqual({ changedPixels: 0, maxChannelDelta: 0 });
      expect(after).toEqual({ changedPixels: 0, maxChannelDelta: 0 });
      await page.mouse.click(p.x, p.y);
      await expect(page.getByLabel('Selected wall')).toHaveValue(String(wallIndex));
      await expect(page.locator('.current-shade')).toContainText(wallIndex === 0 ? 'Burnished Green' : 'Royalty Blue');
      expect(await difference(page), 'Selecting a wall must not repaint it').toEqual({ changedPixels: 0, maxChannelDelta: 0 });
      await page.mouse.move(10, 10);
    }
  }
  // Persist the actual current state to prove both assignments survived all hover/click cycles.
  await page.getByRole('button', { name: 'Saved Looks', exact: true }).click();
  await page.getByLabel('Name this look').fill('After hover');
  await page.getByRole('button', { name: 'Save look', exact: true }).click();
  const looks = await page.evaluate(() => JSON.parse(localStorage.getItem('nerolac-looks-v1')!));
  expect(looks[0].shades).toEqual(assignments);
  expect(looks[0].lighting).toBe('Night');
  expect(looks[1].shades).toEqual(assignments);
  expect(looks[1].lighting).toBe('Afternoon');
});

test('Bedroom: PDF preview and metadata are invariant before, during and after hover', async ({ page }) => {
  await setup(page, rooms[1]);
  const p = await point(page, rooms[1].points[0]);
  for (const phase of ['before', 'during', 'after']) {
    await page.mouse.move(phase === 'during' ? p.x : 10, phase === 'during' ? p.y : 10);
    await settle(page);
    const pending = page.waitForEvent('download');
    // A normal Playwright click would move the cursor off the wall. Invoke the same
    // button action without pointer movement so export really occurs during hover.
    await page.getByRole('button', { name: 'Export', exact: true }).evaluate((button: HTMLButtonElement) => button.click());
    const download = await pending;
    await download.saveAs(path.join(evidence, `bedroom-${phase}.pdf`));
    expect(await page.locator('canvas').evaluate(c => getComputedStyle(c).cursor)).toBe(phase === 'during' ? 'pointer' : 'default');
  }
  const result = JSON.parse(execFileSync('python', [path.resolve('scripts/verify-hover-pdfs.py'), evidence], {
    encoding: 'utf8', env: { ...process.env, PYTHONPYCACHEPREFIX: path.resolve('.cache/pycache') },
  }));
  expect(result.status).toBe('passed');
  expect(result.phases).toBe(3);
});

test('introductory guidance does not tint paint or change it when dismissed', async ({ page }) => {
  await page.goto('/visualiser');
  await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeEnabled();
  const guide = page.getByRole('button', { name: 'Dismiss wall guide' });
  await expect(guide).toBeVisible();
  await recordFrame(page);
  const p = await point(page, rooms[0].points[0]);
  await page.mouse.move(p.x, p.y);
  expect(await difference(page)).toEqual({ changedPixels: 0, maxChannelDelta: 0 });
  await guide.click();
  expect(await difference(page)).toEqual({ changedPixels: 0, maxChannelDelta: 0 });
});
