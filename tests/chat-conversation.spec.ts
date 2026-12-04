import { expect, test, type Page } from '@playwright/test';
import type { ChatReply, ChatUi } from '../src/components/chat-api';

const normal = (reply: string | null, ui: ChatUi | null = null): ChatReply => ({
  reply, ui, humanTakeover: false, botSuppressed: false, escalated: false, resolved: false,
});
const blocks = (ui: Partial<ChatUi>): ChatUi => ({ quickReplies: [], options: [], prompt: '', dealers: [], ...ui });

async function openChat(page: Page) {
  await page.route('**/api/chat/session', route => route.fulfill({ json: { session: 'browser-test-session' } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Ask me anything...' }).click();
  return page.getByRole('dialog', { name: 'Nerolac chat' });
}

test('text, quick reply values, numeric consultation, and latest summary and dealer cards', async ({ page }) => {
  const sent: string[] = [];
  const replies = [
    normal('অবশ্যই! <img src=x onerror=alert(1)>', blocks({ quickReplies: [{ label: 'Plan my paint', value: 'start_consultation' }] })),
    normal('How large is the room?', blocks({ numeric: { label: 'Wall area', placeholder: 'Area', unit: 'sq ft', min: 1 } })),
    normal(null, blocks({
      summary: {
        title: 'Your estimate', shades: [{ name: 'Warm Ivory', code: 'NI12', hex: '#fff4dc' }],
        products: [{ name: 'Nerolac Emulsion', finish: 'Matte', note: '', litres: 8, packs: [{ size: 4, unit: 'L', count: 2 }] }],
        costBdt: 4200, assumptions: ['Two coats'], litres: 8,
      },
      dealers: [{ name: 'Dhaka Paint Centre', address: 'Dhaka', area: '', hours: '', phone: '+880 123456789' }],
    })),
    normal('Colour recommendation ready.'),
  ];
  await page.route('**/api/chat/message', route => {
    sent.push(route.request().postDataJSON().message);
    return route.fulfill({ json: replies[sent.length - 1] });
  });
  const chat = await openChat(page);
  await chat.getByRole('textbox').fill('Amar room er jonno রং চাই');
  await chat.getByRole('textbox').press('Enter');
  await expect(chat.getByText(/অবশ্যই/)).toContainText('<img src=x');
  await expect(chat.locator('img')).toHaveCount(0);
  await chat.getByRole('button', { name: 'Plan my paint' }).click();
  await expect(chat.getByRole('button', { name: 'Plan my paint' })).toBeHidden();
  await expect(chat.getByRole('textbox', { name: 'Wall area' })).toHaveAttribute('inputmode', 'decimal');
  await chat.getByRole('textbox').fill('zero');
  await chat.getByRole('button', { name: 'Send message' }).click();
  await expect(chat.getByRole('alert')).toContainText('Enter a number');
  await chat.getByRole('textbox').fill('১২০');
  await chat.getByRole('button', { name: 'Send message' }).click();
  await expect(chat.getByRole('heading', { name: 'Your estimate' })).toBeVisible();
  await expect(chat.getByText('Warm Ivory · NI12')).toBeVisible();
  await expect(chat.getByText('Nerolac Emulsion')).toBeVisible();
  await expect(chat.getByText('2 × 4 L')).toBeVisible();
  await expect(chat.getByText(/BDT.*4,200/)).toBeVisible();
  await expect(chat.getByText('Two coats')).toBeVisible();
  await expect(chat.getByRole('link', { name: '+880 123456789' })).toHaveAttribute('href', 'tel:+880123456789');
  await chat.getByRole('button', { name: 'Minimise chat' }).click();
  await page.getByRole('button', { name: 'Ask me anything...' }).click();
  await expect(chat.getByRole('heading', { name: 'Your estimate' })).toBeVisible();
  await chat.getByRole('textbox').fill('Any other shades?');
  await chat.getByRole('textbox').press('Enter');
  await expect(chat.getByText('Colour recommendation ready.')).toBeVisible();
  await expect(chat.getByRole('heading', { name: 'Your estimate' })).toBeHidden();
  expect(sent).toEqual(['Amar room er jonno রং চাই', 'start_consultation', '120', 'Any other shades?']);
});

test('agent polls deduplicate, pause while hidden or closed, and resume from the last message ID', async ({ page }) => {
  const cursors: string[] = [];
  await page.clock.install();
  await page.route('**/api/chat/message', route => route.fulfill({ json: {
    ...normal(null), escalated: true, humanTakeover: true, botSuppressed: true,
  } }));
  await page.route('**/api/chat/messages?*', route => {
    cursors.push(new URL(route.request().url()).searchParams.get('after_id')!);
    return route.fulfill({ json: { messages: cursors.length === 1 ? [] : [
      { id: 5, message: 'Hello from the Nerolac team.' },
      { id: 5, message: 'Hello from the Nerolac team.' },
    ], cursor: cursors.length === 1 ? 0 : 5, resolved: false } });
  });
  const chat = await openChat(page);
  await chat.getByRole('textbox').fill('Speak to an agent');
  await chat.getByRole('textbox').press('Enter');
  await expect(chat.getByText('Waiting for a Nerolac agent to reply.')).toBeVisible();
  await expect.poll(() => cursors.length).toBe(1);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.fastForward(16000);
  expect(cursors).toEqual(['0']);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(chat.getByText('Hello from the Nerolac team.')).toHaveCount(1);
  await chat.getByRole('button', { name: 'Minimise chat' }).click();
  await page.clock.fastForward(16000);
  expect(cursors).toEqual(['0', '0']);
  await page.getByRole('button', { name: 'Ask me anything...' }).click();
  await expect.poll(() => cursors).toEqual(['0', '0', '5']);
  await expect(chat.getByText('Hello from the Nerolac team.')).toHaveCount(1);
});

test('the wakeup notice appears after 15 seconds and a timeout does not trigger another submission', async ({ page }) => {
  let submits = 0;
  let finish!: () => void;
  const ready = new Promise<void>(resolve => { finish = resolve; });
  await page.clock.install();
  await page.route('**/api/chat/message', async route => {
    submits++;
    await ready;
    await route.fulfill({ status: 504, json: { error: 'timeout' } });
  });
  const chat = await openChat(page);
  await chat.getByRole('textbox').fill('Hello');
  await chat.getByRole('textbox').press('Enter');
  await expect(chat.getByText('Nerolac is typing…')).toBeVisible();
  await chat.getByRole('textbox').fill('Do not send yet');
  await chat.getByRole('textbox').press('Enter');
  await expect(chat.getByRole('button', { name: 'Send message' })).toBeDisabled();
  await expect.poll(() => submits).toBe(1);
  await page.clock.fastForward(15000);
  await expect(chat.getByText(/service is waking up/)).toBeVisible();
  finish();
  await expect(chat.getByRole('alert')).toContainText('may have been delivered');
  await page.clock.fastForward(10000);
  expect(submits).toBe(1);
});

for (const [status, error, feedback] of [
  [502, 'upstream_auth', 'could not connect'], [422, 'invalid_message', 'between 1 and 2,000'],
  [429, 'upstream_quota', 'service limit'], [502, 'upstream_unavailable', 'may have been delivered'],
] as const) {
  test(`chat displays a friendly ${error} message`, async ({ page }) => {
    await page.route('**/api/chat/message', route => route.fulfill({ status, json: { error } }));
    const chat = await openChat(page);
    await chat.getByRole('textbox').fill('Hello');
    await chat.getByRole('textbox').press('Enter');
    await expect(chat.getByRole('alert')).toContainText(feedback);
  });
}
