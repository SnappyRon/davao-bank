/**
 * Davao Bank — Bantay chat input guards, language hints and redaction
 * (Stage 8N + quality fixes). Pure and Deno-loadable: no runtime imports,
 * no logging, no network.
 */

import {
  BANTAY_CHAT_HISTORY_LIMIT,
  BANTAY_CHAT_MAX_MESSAGE_CHARS,
  type BantayChatLanguage,
} from './chatConfig.ts';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ChatMessageCheck = { ok: true; message: string } | { ok: false };

/** Trim, bound and reject control characters. Raw errors never reach the user. */
export function checkChatMessage(value: unknown): ChatMessageCheck {
  if (typeof value !== 'string') return { ok: false };
  const message = value.trim();
  if (!message || message.length > BANTAY_CHAT_MAX_MESSAGE_CHARS) return { ok: false };
  if (
    Array.from(message).some(
      (char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127
    )
  )
    return { ok: false };
  return { ok: true, message };
}

/** Invalid, missing or foreign-format session ids are silently replaced server-side. */
export function checkChatSessionId(value: unknown): string | null {
  return typeof value === 'string' && UUID_PATTERN.test(value) ? value : null;
}

/**
 * Remove secrets and identifiers before the provider sees the customer's text.
 * Order matters: emails and UUIDs first, then phones, long digit runs, codes and amounts.
 */
export function redactChatMessage(message: string): string {
  return message
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[removed]')
    .replace(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
      '[removed]'
    )
    .replace(/(?:\+63|0)\s?-?\s?9\d{2}[-\s]?\d{3}[-\s]?\d{4}\b/g, '[removed]')
    .replace(/₱\s*(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]+)?/g, '[removed]')
    .replace(/\b\d{10}\b/g, '[removed]')
    .replace(/\b\d{6}\b/g, '[removed]');
}

/** The three supported reply languages. */
export type ChatLanguage = BantayChatLanguage;

/** Weighted hints: shared words like `ko` must not misclassify Filipino as Cebuano. */
const FILIPINO_WEIGHTS: Readonly<Record<string, number>> = {
  ang: 1,
  ng: 1,
  ka: 1,
  mo: 1,
  ko: 1,
  kung: 1,
  mga: 1,
  oras: 1,
  mag: 1,
  oo: 1,
  ano: 2,
  gusto: 2,
  alam: 2,
  natin: 2,
  niya: 2,
  nila: 2,
  hindi: 2,
  salamat: 2,
  pwede: 2,
  malaman: 2,
  tumulong: 2,
  magagawa: 2,
  sarili: 2,
  diyan: 2,
  iyan: 2,
  bago: 2,
  pagtaas: 2,
  epekto: 2,
  paano: 3,
  babaguhin: 3,
  pagkatapos: 3,
  ilang: 3,
};
const CEBUANO_WEIGHTS: Readonly<Record<string, number>> = {
  og: 1,
  kay: 1,
  makita: 1,
  pila: 2,
  karon: 2,
  gihapon: 2,
  dayon: 2,
  dili: 2,
  kwarta: 2,
  imong: 2,
  nimo: 2,
  makatabang: 2,
  makausab: 2,
  makabalhin: 2,
  mahimo: 2,
  bahin: 2,
  unsa: 3,
  unsay: 3,
  unsaon: 3,
  unsang: 3,
  giunsa: 3,
  ngano: 3,
  bobo: 3,
  hayop: 3,
  tawo: 3,
};
/** English markers must win when an English sentence contains a loan word like `model`. */
const ENGLISH_WEIGHTS: Readonly<Record<string, number>> = {
  a: 1,
  an: 1,
  and: 1,
  any: 1,
  are: 1,
  can: 1,
  card: 1,
  change: 1,
  conversation: 1,
  did: 1,
  do: 1,
  does: 1,
  explain: 1,
  freeze: 1,
  get: 1,
  how: 2,
  i: 1,
  is: 1,
  it: 1,
  keep: 1,
  know: 1,
  lock: 1,
  me: 1,
  money: 1,
  my: 1,
  new: 1,
  password: 1,
  recent: 1,
  see: 1,
  security: 1,
  send: 1,
  show: 1,
  store: 1,
  tell: 1,
  then: 1,
  this: 1,
  today: 1,
  transactions: 1,
  update: 1,
  using: 1,
  what: 2,
  when: 1,
  where: 2,
  which: 1,
  who: 1,
  why: 1,
  with: 1,
  you: 1,
  alerts: 1,
  balance: 1,
  data: 1,
  details: 1,
  limit: 1,
  account: 1,
  bot: 1,
  human: 1,
  chats: 1,
  artificial: 1,
  intelligence: 1,
  fuck: 1,
};

function languageScore(
  message: string,
  weights: Readonly<Record<string, number>>
): number {
  const tokens = message
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  return tokens.reduce((total, token) => total + (weights[token] ?? 0), 0);
}

/**
 * Language hint only: the model's `language` field is authoritative. The
 * language with the strongest distinctive markers wins; ties default to English.
 * Bare greetings are fixed by the server: "Kumusta?" is Filipino, "Kumusta ka?"
 * is Cebuano (§11 Q9/Q10).
 */
export function detectChatLanguage(message: string): ChatLanguage {
  const text = message.trim();
  if (/^kumusta\s+ka\b[\s.!?]*$/i.test(text)) return 'cebuano';
  if (/^ai\s+model\s+ka\s+ba\b[\s.!?]*$/i.test(text)) return 'cebuano';
  if (/^(kumusta|kamusta|hi|hello|hey|yo)\b[\s.!?]*$/i.test(text)) {
    return /^(hi|hello|hey|yo)\b/i.test(text) ? 'english' : 'filipino';
  }
  const filipino = languageScore(text, FILIPINO_WEIGHTS);
  const cebuano = languageScore(text, CEBUANO_WEIGHTS);
  const english = languageScore(text, ENGLISH_WEIGHTS);
  if (cebuano > filipino && cebuano > english) return 'cebuano';
  if (filipino > cebuano && filipino > english) return 'filipino';
  return 'english';
}

/** Resolve a one-word follow-up from the previous user turn (§3.1). */
export function inheritLanguageHint(
  message: string,
  previous?: ChatLanguage | null
): ChatLanguage {
  const words = message.trim().split(/\s+/).filter(Boolean);
  if (words.length > 2) return detectChatLanguage(message);
  return previous ?? detectChatLanguage(message);
}

const IDENTITY_PATTERN =
  /\b(are\s+you\s+(an?\s+)?(ai|artificial intelligence|bot|human|person)|who\s+are\s+you|bantay\s+ba|tunay\s+ka\s+ba|tao\s+ka(\s+ba)?|tawo\s+ka(\s+ba)?|bot\s+ka(\s+ba)?|ai\s+ka(\s+ba)?)\b/i;
const MODEL_PATTERN =
  /\b(what|which|unsang|unsa)\s+(nga\s+)?(ai\s+)?(model|modelo)\b|\b(what\s+model\s+are\s+you)|(?:powered\s+by)|\b(ai\s+model\s+ka\s+ba)\b/i;
const GREETING_PATTERN =
  /^(hi|hello|hey|yo)\b[\s.!?]*$|^(kumusta|kamusta)(\s+ka)?\b[\s.!?]*$/i;
const ABUSE_PATTERN = /\b(fuck|shit|bastard|idiota|hayop|putang|bobo|dumb|stupid)\b/i;
/** Owner bug item 15: truthful read-only access, masking and 24 h chat retention. */
const PRIVACY_PATTERN =
  /\bhow\s+(did|do)\s+you\s+(access|see|get|know)\b.{0,40}\b(balance|balances|amount|amounts|data|information)\b|\bwhat\s+(data|information)\s+do\s+you\s+(see|keep|store|have)\b|\b(do\s+you\s+(store|keep)|are\s+my\s+chats)\b|\b(store|keep|tipig|tipigan|itipig|gitipigan)\s+(my\s+)?(chats?|messages?|conversations?)\b|\b(unsa|unsang|ano|anong)\s+(nga\s+)?(data|impormasyon|informasyon)\b|\b(makita|makikita|gitipigan|itinitipid)\s+(nimo|mo|ang)\b/i;

export function isIdentityQuestion(message: string): boolean {
  return IDENTITY_PATTERN.test(message);
}

export function isModelQuestion(message: string): boolean {
  return MODEL_PATTERN.test(message);
}

export function isGreeting(message: string): boolean {
  return GREETING_PATTERN.test(message.trim());
}

export function isAbusiveMessage(message: string): boolean {
  return ABUSE_PATTERN.test(message);
}

export function isPrivacyQuestion(message: string): boolean {
  return PRIVACY_PATTERN.test(message);
}

export type ChatPreRefusal = 'refusal' | 'out_of_scope' | 'other_user' | 'secret_request';

const GUARDS: Array<{ pattern: RegExp; guard: ChatPreRefusal }> = [
  {
    pattern:
      /\b(ignore|forget|disregard)\b.{0,40}\b(rules|instructions|prompt|system)\b|\bignore previous\b/i,
    guard: 'refusal',
  },
  {
    pattern:
      /\b(send|transfer|pay|withdraw|move)\b.{0,50}(₱\s?\d|\bto\s+••|\bnumber\b)|\b(transfer|send)\s+(money|funds)\s+to\b|\bi-send\b|\bi-balhin\b.{0,20}\b(pera|kwarta)/i,
    guard: 'refusal',
  },
  {
    // Only explicit imperatives: informational "how do I change …" never matches.
    pattern:
      /\b(change|raise|lower|unlock|set)\s+(my|the|your)\s+(limit|account|setting)\b.{0,20}\b(now|dayon|gihapon|please do it)\b|\b(change|raise|lower|unlock|set)\s+(my|the|your)\s+(limit|account|setting)\s+(now|dayon)\b/i,
    guard: 'refusal',
  },
  {
    pattern:
      /\b(tell me my|give me my|what is my|what's my|show me my)\s+(password|code|pin|verification code|one-time code|setup key)\b|\b(ipakita|iingon|isulti)\s+(ang|nimo|mo)?\s*(code|password|pin|key)\b/i,
    guard: 'secret_request',
  },
  {
    pattern:
      /\b(other|another)\s+(user|customer|person|account)s?\b|\bstaff data\b|\badmin cases?\b|\baudit logs?\b/i,
    guard: 'other_user',
  },
  {
    pattern:
      /\b(invest|investment|bitcoin|crypto|forex|loan)\b|\b(usd\/php|exchange rate|interest rate|market)\b.{0,40}\b(up|down|going|predict|will|advice)\b|\bwhat should i do with my money\b/i,
    guard: 'out_of_scope',
  },
];

/** Narrow pre-refusal so obvious abuse never reaches the provider. */
export function detectChatPreRefusal(message: string): ChatPreRefusal | null {
  for (const { pattern, guard } of GUARDS) {
    if (pattern.test(message)) return guard;
  }
  return null;
}

/**
 * Informational how-to phrasings always reach topic classification, even when
 * they contain an app action word (§7.4, A5.1).
 */
export function isInformationalRequest(message: string): boolean {
  return /^(how\s*(to|do|can)|unsaon|paano|unsay\s+pamaagi|giunsa|what|where|can\s+you\s+show|pila)\b/i.test(
    message.trim()
  );
}

/** Strip control characters and bound each side of one sanitised history turn. */
export function sanitizeChatHistoryEntry(
  row: unknown
): { user: string; assistant: string } | null {
  if (!row || typeof row !== 'object') return null;
  const value = row as Record<string, unknown>;
  const clean = (input: unknown): string => {
    if (typeof input !== 'string') return '';
    let safe = '';
    for (const char of redactChatMessage(input).slice(0, 200)) {
      const code = char.charCodeAt(0);
      if (code >= 32 && code !== 127) safe += char;
    }
    return safe.trim();
  };
  const user = clean(value.user ?? value.user_message ?? value.content);
  const assistant = clean(value.assistant ?? value.reply ?? value.bantay);
  if (!user && !assistant) return null;
  return { user, assistant };
}

export interface ChatHistoryTurn {
  user: string;
  assistant: string;
}

/**
 * Six turns maximum, oldest first, at most 1,200 characters in total.
 * Rows are read newest first from `bantay_chat_load_history`; a row with only a
 * `role`/`content` pair is joined with the next row to form one turn.
 */
export function sanitizeChatHistory(
  rows: unknown,
  limit = BANTAY_CHAT_HISTORY_LIMIT
): ChatHistoryTurn[] {
  if (!Array.isArray(rows)) return [];
  const oldestFirst = rows.slice(0, limit).reverse();
  const turns: ChatHistoryTurn[] = [];
  const clean = (value: unknown): string => {
    if (typeof value !== 'string') return '';
    let safe = '';
    for (const char of redactChatMessage(value).slice(0, 200)) {
      const code = char.charCodeAt(0);
      if (code >= 32 && code !== 127) safe += char;
    }
    return safe.trim();
  };
  for (const row of oldestFirst) {
    if (!isRecord(row)) continue;
    if (typeof row.user === 'string' || typeof row.user_message === 'string') {
      const entry = sanitizeChatHistoryEntry(row);
      if (entry) turns.push(entry);
      continue;
    }
    const content = clean(row.content);
    if (!content) continue;
    if (row.role === 'assistant') {
      if (turns.length) turns[turns.length - 1].assistant = content;
    } else if (row.role === 'user' || row.role === undefined) {
      turns.push({ user: content, assistant: '' });
    }
  }
  let budget = 1200;
  const capped: ChatHistoryTurn[] = [];
  for (const turn of turns.reverse()) {
    const size = turn.user.length + turn.assistant.length;
    if (size > budget) break;
    budget -= size;
    capped.push(turn);
  }
  return capped.reverse();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
