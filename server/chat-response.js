const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const list = value => Array.isArray(value) ? value.slice(0, 30) : [];
const text = (value, limit = 350) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
const amount = value => number(value) ?? (text(value, 80) || undefined);
const label = value => text(value, 120);

function choices(value) {
  return list(value).flatMap(item => {
    const choice = object(item);
    const title = label(choice.label);
    const submit = text(choice.value, 2000);
    return title && submit ? [{ label: title, value: submit }] : [];
  });
}

function summaryCard(value) {
  const summary = object(value);
  const shades = list(summary.shades ?? summary.shade_swatches).flatMap(item => {
    const shade = object(item);
    const name = label(shade.name ?? shade.shade_name);
    const code = label(shade.code ?? shade.shade_code);
    const hex = text(shade.hex ?? shade.hex_code, 20);
    return name || code ? [{ name, code, hex: /^#[0-9a-f]{6}$/i.test(hex) ? hex : undefined }] : [];
  });
  const products = list(summary.products ?? summary.recommendations ?? summary.product_recommendations).flatMap(item => {
    const product = object(item);
    const name = label(product.name ?? product.product_name ?? item);
    if (!name) return [];
    const packs = list(product.packs ?? product.pack_sizes ?? product.pack_plan).flatMap(item => {
      const pack = object(item);
      const size = amount(pack.size ?? pack.size_l ?? pack.litres ?? pack.size_liters ?? item);
      return size === undefined ? [] : [{
        size,
        unit: label(pack.unit) || (typeof size === 'number' ? 'L' : undefined),
        count: number(pack.count ?? pack.quantity),
        costBdt: number(pack.cost_bdt ?? pack.price_bdt),
      }];
    });
    return [{
      name, finish: label(product.finish), note: text(product.note ?? product.reason),
      litres: amount(product.litres ?? product.liters ?? product.quantity_l ?? product.liters_required),
      packs, costBdt: number(product.estimated_cost_bdt ?? product.cost_bdt),
    }];
  });
  const litres = amount(summary.total_litres ?? summary.total_liters ?? summary.paint_liters ?? summary.liters_required);
  const costBdt = number(summary.estimated_cost_bdt ?? summary.total_cost_bdt);
  const assumptions = (typeof summary.assumptions === 'string' ? [summary.assumptions] : list(summary.assumptions))
    .map(item => text(item)).filter(Boolean);
  if (shades.length || products.length || assumptions.length || litres !== undefined || costBdt !== undefined) {
    return { title: label(summary.title), shades, products, litres, costBdt, assumptions };
  }
}

function publicUi(value) {
  const ui = object(value);
  const consultation = object(ui.consultation ?? ui.consultation_step);
  const input = object(consultation.input ?? ui.input);
  const inputType = input.type ?? consultation.input_type;
  const numeric = inputType === 'number' || inputType === 'numeric' ? {
    label: label(input.label ?? consultation.input_label),
    placeholder: label(input.placeholder),
    unit: label(input.unit ?? consultation.unit),
    min: number(input.min),
    max: number(input.max),
  } : undefined;
  const quickReplies = choices(ui.quick_replies);
  const options = choices(consultation.options ?? consultation.choices ?? consultation.buttons);
  const prompt = text(consultation.prompt ?? consultation.question);
  const summary = summaryCard(ui.summary ?? ui.summary_card ?? consultation.summary);
  const dealers = list(ui.dealers ?? ui.dealer_cards).flatMap(item => {
    const dealer = object(item);
    const name = label(dealer.name ?? dealer.dealer_name);
    return name ? [{
      name, address: text(dealer.address), area: label(dealer.area ?? dealer.district),
      phone: label(dealer.phone ?? dealer.mobile), hours: label(dealer.hours),
    }] : [];
  });
  return quickReplies.length || options.length || prompt || numeric || summary || dealers.length
    ? { quickReplies, options, prompt, numeric, summary, dealers } : null;
}

export function publicMessage(payload) {
  if (!payload || !Number.isSafeInteger(payload.conversation_id) || typeof payload.status !== 'string' ||
      (payload.reply !== null && typeof payload.reply !== 'string') ||
      ['human_takeover', 'bot_suppressed', 'escalated'].some(field => typeof payload[field] !== 'boolean')) {
    throw new Error('Invalid chat response');
  }
  return {
    reply: text(payload.reply, 12000) || null,
    ui: payload.bot_suppressed ? null : publicUi(payload.ui),
    humanTakeover: payload.human_takeover,
    botSuppressed: payload.bot_suppressed,
    escalated: payload.escalated,
    resolved: payload.status === 'resolved' || payload.status === 'closed',
  };
}

export function publicPoll(payload, sender, afterId) {
  const rows = Array.isArray(payload) ? payload : payload?.messages;
  if (!Array.isArray(rows)) throw new Error('Invalid poll response');
  const metadata = object(payload?.conversation);
  if (metadata.sender_id !== undefined && metadata.sender_id !== sender) throw new Error('Invalid poll sender');
  let cursor = afterId;
  const messages = new Map();
  for (const item of rows) {
    const row = object(item);
    if (row.sender_id !== undefined && row.sender_id !== sender) throw new Error('Invalid poll sender');
    if (!Number.isSafeInteger(row.id) || row.id <= afterId) continue;
    cursor = Math.max(cursor, row.id);
    const message = text(row.message, 3000);
    if (['agent', 'human', 'human_agent'].includes(row.role) && message) messages.set(row.id, { id: row.id, message });
  }
  const status = payload.status ?? metadata.status;
  return { cursor, messages: [...messages.values()].sort((a, b) => a.id - b.id), resolved: status === 'resolved' || status === 'closed' };
}
