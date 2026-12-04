export type ChatChoice = { label: string; value: string };
export type NumericInput = { label: string; placeholder: string; unit: string; min?: number; max?: number };
type Amount = number | string;
export type ChatUi = {
  quickReplies: ChatChoice[];
  options: ChatChoice[];
  prompt: string;
  numeric?: NumericInput;
  summary?: {
    title: string;
    shades: { name: string; code: string; hex?: string }[];
    products: {
      name: string; finish: string; note: string; litres?: Amount; costBdt?: number;
      packs: { size: Amount; unit?: string; count?: number; costBdt?: number }[];
    }[];
    litres?: Amount;
    costBdt?: number;
    assumptions: string[];
  };
  dealers: { name: string; address: string; area: string; phone: string; hours: string }[];
};
export type ChatReply = {
  reply: string | null;
  ui: ChatUi | null;
  humanTakeover: boolean;
  botSuppressed: boolean;
  escalated: boolean;
  resolved: boolean;
};
export type AgentPoll = { cursor: number; messages: { id: number; message: string }[]; resolved: boolean };

export class ChatError extends Error {
  constructor(readonly code: string, readonly retryAfter = 0) { super(code); }
}

export async function chatRequest<T>(path: string, options: { session?: string; message?: string; signal?: AbortSignal } = {}): Promise<T> {
  const headers = new Headers({ 'X-Nerolac-Chat': '1' });
  if (options.session) headers.set('X-Nerolac-Session', options.session);
  if (options.message !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(`/api/chat/${path}`, {
    method: path === 'session' || options.message !== undefined ? 'POST' : 'GET',
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    signal: options.signal,
    body: options.message === undefined ? undefined : JSON.stringify({ message: options.message }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const code = data?.error ?? (response.status === 401 || response.status === 403 ? 'forbidden' : 'upstream_unavailable');
    throw new ChatError(code, Math.max(0, Number(response.headers.get('Retry-After')) || 0));
  }
  return data;
}

export function chatErrorMessage(error: unknown, submitted: boolean) {
  switch (error instanceof ChatError ? error.code : '') {
    case 'forbidden':
    case 'upstream_auth': return 'Chat could not connect. Please try again later.';
    case 'invalid_request':
    case 'invalid_message':
    case 'message_size': return 'Enter a message between 1 and 2,000 characters.';
    case 'upstream_quota': return 'Chat has reached its service limit. Please try again later.';
    case 'rate_limited': return 'Chat has reached its usage limit. Please wait before trying again.';
    case 'message_pending': return 'A previous message is still being processed. Please wait.';
    case 'chat_unavailable': return 'Chat is temporarily unavailable. Please try again later.';
    case 'session_changed': return 'Your chat session changed or expired. Send a message to start a new conversation.';
    case 'timeout': return 'The service took too long to respond. Your message may have been delivered.';
    default: return submitted
      ? 'Chat lost its connection. Your message may have been delivered.'
      : 'Chat is temporarily unavailable. Please try again later.';
  }
}
