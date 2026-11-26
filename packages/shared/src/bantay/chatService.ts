/**
 * Davao Bank — Bantay chat request/response pipeline (Phase 8 · Stage 8N).
 *
 * Pure, Deno-loadable and injectable: the Edge Function supplies real Supabase
 * clients, Deno.env and fetch; Jest supplies mocks. The model is called only after
 * quota and global reservation succeed, and no tools or money/settings RPCs exist.
 */

import {
  BANTAY_CHAT_ABUSE_ANSWERS,
  BANTAY_CHAT_CONTEXT_VERSION,
  BANTAY_CHAT_DAILY_LIMIT_ANSWERS,
  BANTAY_CHAT_FALLBACK_ANSWERS,
  BANTAY_CHAT_GREETING_ANSWERS,
  BANTAY_CHAT_HISTORY_LIMIT,
  BANTAY_CHAT_IDENTITY_ANSWERS,
  BANTAY_CHAT_LANGUAGES,
  BANTAY_CHAT_MINUTE_LIMIT_ANSWERS,
  BANTAY_CHAT_MODEL_ANSWERS,
  BANTAY_CHAT_MODEL_ID,
  BANTAY_CHAT_NO_ARTICLE_REPLY,
  BANTAY_CHAT_NO_MATCH_ANSWERS,
  BANTAY_CHAT_OTHER_USER_ANSWERS,
  BANTAY_CHAT_OUT_OF_SCOPE_ANSWERS,
  BANTAY_CHAT_PRIVACY_ANSWERS,
  BANTAY_CHAT_REFUSAL_ANSWERS,
  BANTAY_CHAT_RETRY_MAX_MS,
  BANTAY_CHAT_RETRY_MIN_MS,
  BANTAY_CHAT_STORE,
  BANTAY_CHAT_SYSTEM_PROMPT,
  BANTAY_CHAT_SEED,
  BANTAY_CHAT_THINKING_LEVEL,
  BANTAY_CHAT_TIMEOUT_MS,
  BANTAY_CHAT_TOPICS,
  BANTAY_CHAT_TOTAL_TIMEOUT_MS,
  BANTAY_CHAT_MAX_OUTPUT_TOKENS,
  actionsForTopic,
  type BantayChatActionId,
  type BantayChatLanguage,
  type BantayChatLimitReason,
  type BantayChatSource,
  type BantayChatTopic,
} from './chatConfig.ts';
import { buildChatMaskedContext, NEUTRAL_CHAT_FACTS } from './chatContext.ts';
import {
  chatArticleCacheKey,
  chatArticleDetail,
  chatArticleText,
  createChatArticleCache,
  findChatArticle,
  type ChatArticleCache,
} from './chatHelp.ts';
import {
  allowedAmountFacts,
  allowedDateFacts,
  allowedMaskedSuffixes,
  buildAccountFacts,
  buildActivityCard,
  buildBalanceCard,
  buildLimitCard,
  buildSpendingCard,
  classifyChatLookup,
  manilaMonth,
  BANTAY_CHAT_LOOKUP_STEPS,
  type BantayChatCard,
  type BantayChatLookup,
} from './chatLookups.ts';
import {
  checkChatMessage,
  checkChatSessionId,
  detectChatLanguage,
  detectChatPreRefusal,
  inheritLanguageHint,
  isAbusiveMessage,
  isGreeting,
  isIdentityQuestion,
  isModelQuestion,
  isPrivacyQuestion,
  redactChatMessage,
  sanitizeChatHistory,
} from './chatRedact.ts';
import { extractGeminiText, GEMINI_API_URL } from './gemini.ts';
import {
  parseChatModelOutput,
  validateChatModelOutputDetailed,
} from './chatValidator.ts';
import type { BantayChatStep, BantayChatStepData } from './chatStream.ts';

export interface ChatRpcResult<T> {
  data: T | null;
  error: { message?: string } | null;
}

export interface ChatQuery {
  eq(column: string, value: unknown): ChatQuery;
  order(column: string, options?: { ascending?: boolean }): ChatQuery;
  limit(count: number): PromiseLike<ChatRpcResult<unknown[]>>;
  maybeSingle(): PromiseLike<ChatRpcResult<unknown>>;
}

export interface ChatCallerClient {
  auth: {
    getUser(jwt: string): PromiseLike<{
      data: { user: { id: string } } | null;
      error: unknown;
    }>;
  };
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<ChatRpcResult<unknown>>;
  from(table: string): { select(columns: string): ChatQuery };
}

export interface ChatConfigQuery {
  select(columns: string): {
    eq(
      column: string,
      value: unknown
    ): {
      maybeSingle(): PromiseLike<ChatRpcResult<unknown>>;
    };
  };
}

export interface ChatServiceClient {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<ChatRpcResult<unknown>>;
  from?(table: string): ChatConfigQuery;
}

export interface BantayChatDeps {
  body: unknown;
  jwt: string;
  caller: ChatCallerClient;
  service: ChatServiceClient;
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
  cache?: ChatArticleCache;
  contextVersion?: string | null;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (entry: Record<string, unknown>) => void;
  /** Best-effort progress hook; receiving a frame never changes chat behaviour. */
  onStep?: (data: BantayChatStepData) => void | Promise<void>;
  /** Reason code only — never a key, prompt, payload or user text. */
  diagnostic?: (code: BantayChatDiagnosticCode) => void;
}

export type BantayChatDiagnosticCode =
  `model_http_${number}` | 'model_timeout' | 'model_parse' | `validator_${string}`;

export interface BantayChatResponseBody {
  reply: string;
  actions: BantayChatActionId[];
  source: BantayChatSource;
  session_id: string;
  quota_remaining: number;
  /** Server-built only; never model-generated and never read from history. */
  cards: BantayChatCard[];
  /** Language of `reply`, so the app can caption Show more consistently. */
  language: BantayChatLanguage;
  /** Work actually used for THIS answer; progress frames never imply attribution. */
  used_steps: BantayChatStep[];
  topic?: BantayChatTopic;
  detail?: string;
  limit_reason?: BantayChatLimitReason;
}

export interface BantayChatResult {
  status: number;
  body: BantayChatResponseBody | { error: string };
}

const DAILY_SALT = Math.random().toString(36).slice(2); // in memory only, never logged

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requestId(nowMs: number): string {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `${nowMs}-${random}`;
}

async function hashedUserKey(userId: string): Promise<string> {
  if (!globalThis.crypto?.subtle) return 'unavailable';
  try {
    const digest = await globalThis.crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${userId}|${DAILY_SALT}`)
    );
    return Array.from(new Uint8Array(digest))
      .slice(0, 12)
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return 'unavailable';
  }
}

function localized(
  map: Readonly<Record<BantayChatLanguage, string>>,
  language: BantayChatLanguage
): string {
  return map[language] ?? map.english;
}

function limitReply(reason: BantayChatLimitReason, language: BantayChatLanguage): string {
  if (reason === 'daily_limit')
    return localized(BANTAY_CHAT_DAILY_LIMIT_ANSWERS, language);
  if (reason === 'rate_limited')
    return localized(BANTAY_CHAT_MINUTE_LIMIT_ANSWERS, language);
  return localized(BANTAY_CHAT_FALLBACK_ANSWERS, language);
}

function response(
  reply: string,
  actions: BantayChatActionId[],
  source: BantayChatSource,
  sessionId: string,
  remaining: number,
  cards: readonly BantayChatCard[] = [],
  detail?: string | null,
  limitReason?: BantayChatLimitReason,
  language: BantayChatLanguage = 'english',
  usedSteps: readonly BantayChatStep[] = [],
  topic?: BantayChatTopic
): BantayChatResult {
  const body: BantayChatResponseBody = {
    reply,
    actions,
    source,
    session_id: sessionId,
    quota_remaining: remaining,
    cards: cards.map((card) => Object.freeze(card) as BantayChatCard),
    language,
    used_steps: [...new Set(usedSteps)],
  };
  if (detail) body.detail = detail;
  if (limitReason) body.limit_reason = limitReason;
  if (topic) body.topic = topic;
  return { status: 200, body };
}

function fallback(
  sessionId: string,
  reason?: BantayChatLimitReason,
  language: BantayChatLanguage = 'english'
): BantayChatResult {
  const effective = reason ?? 'chat_disabled';
  return response(
    limitReply(effective, language),
    [],
    'fallback',
    sessionId,
    0,
    [],
    null,
    effective,
    language
  );
}

/**
 * Caller-scoped, read-only lookups. All reads go through the caller JWT so RLS
 * applies; no service-role client, no `user_id` from the request body and no
 * money or settings RPC is ever called here. Any failure yields no card.
 */
async function loadLookupCard(
  deps: BantayChatDeps,
  lookup: BantayChatLookup,
  userId: string,
  hideBalance: boolean,
  nowMs: number
): Promise<BantayChatCard | null> {
  try {
    if (lookup === 'balance') {
      const result = await deps.caller
        .from('account_balances')
        .select('type,account_number,balance')
        .eq('user_id', userId)
        .limit(5);
      if (result.error || !Array.isArray(result.data)) return null;
      return buildBalanceCard(result.data.filter(isRecord), hideBalance);
    }
    if (lookup === 'recent_activity') {
      const result = await deps.caller.rpc('get_account_transactions', {
        p_account_id: null,
      });
      if (result.error || !Array.isArray(result.data)) return null;
      return buildActivityCard(result.data.filter(isRecord), hideBalance);
    }
    if (lookup === 'monthly_spending') {
      const result = await deps.caller.rpc('get_monthly_summary', { p_month: null });
      if (result.error || !Array.isArray(result.data)) return null;
      return buildSpendingCard(
        result.data.filter(isRecord),
        manilaMonth(nowMs),
        hideBalance
      );
    }
    const result = await deps.caller.rpc('get_security_settings');
    if (result.error || !isRecord(result.data)) return null;
    return buildLimitCard(
      result.data.daily_transfer_limit_centavos,
      result.data.remaining_today_centavos,
      hideBalance
    );
  } catch {
    return null;
  }
}

interface ProviderResult {
  text: string | null;
  attempts: number;
  blocked: boolean;
  retryable: boolean;
  retryStatus?: number;
}

function retryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status < 600);
}

async function requestProvider(
  deps: BantayChatDeps,
  userId: string,
  payload: string,
  apiKey: string,
  startedMs: number,
  preReserved = false
): Promise<ProviderResult> {
  const doFetch = deps.fetchImpl ?? fetch;
  const sleep =
    deps.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
  const now = deps.now ?? Date.now;
  const deadline = startedMs + BANTAY_CHAT_TOTAL_TIMEOUT_MS;
  const body = {
    model: BANTAY_CHAT_MODEL_ID,
    store: BANTAY_CHAT_STORE,
    system_instruction: BANTAY_CHAT_SYSTEM_PROMPT,
    generation_config: {
      seed: BANTAY_CHAT_SEED,
      thinking_level: BANTAY_CHAT_THINKING_LEVEL,
      max_output_tokens: BANTAY_CHAT_MAX_OUTPUT_TOKENS,
    },
    // Interactions API structured output: type:'text', mime_type and `schema`.
    // `json_schema`/`strict` is the OpenAI shape and makes Gemini return 400.
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          topic: { type: 'string', enum: [...BANTAY_CHAT_TOPICS] },
          language: { type: 'string', enum: [...BANTAY_CHAT_LANGUAGES] },
          reply: { type: 'string' },
          refused: { type: 'boolean' },
        },
        required: ['topic', 'language', 'reply', 'refused'],
        additionalProperties: false,
      },
    },
    input: payload,
  };

  let attempts = 0;
  let retryable = false;
  let retryStatus: number | undefined;
  // A lookup request reserves once before its read; retries still reserve here.
  let reserved = preReserved;
  while (attempts < 2) {
    // Reserve BEFORE every provider attempt, including the retry. Fail closed.
    if (!reserved) {
      const reservation = await deps.service.rpc('bantay_chat_reserve_model_call', {
        p_user_id: userId,
      });
      if (
        reservation.error ||
        !isRecord(reservation.data) ||
        reservation.data.allowed !== true
      ) {
        return { text: null, attempts, blocked: true, retryable: false };
      }
    }
    reserved = false;
    if (now() >= deadline) break;
    attempts += 1;
    let phase: 'fetch' | 'parse' = 'fetch';
    try {
      const response = await doFetch(GEMINI_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(BANTAY_CHAT_TIMEOUT_MS),
      });
      if (!response.ok) {
        deps.diagnostic?.(`model_http_${response.status}`);
        retryable = retryableStatus(response.status);
        retryStatus = response.status;
        if (retryable && attempts < 2 && now() + BANTAY_CHAT_TIMEOUT_MS < deadline) {
          await sleep(
            BANTAY_CHAT_RETRY_MIN_MS +
              Math.floor(
                Math.random() * (BANTAY_CHAT_RETRY_MAX_MS - BANTAY_CHAT_RETRY_MIN_MS + 1)
              )
          );
          continue;
        }
        return { text: null, attempts, blocked: false, retryable, retryStatus };
      }
      phase = 'parse';
      const text = extractGeminiText(await response.json());
      if (!text) deps.diagnostic?.('model_parse');
      return { text, attempts, blocked: false, retryable: false };
    } catch {
      deps.diagnostic?.(phase === 'parse' ? 'model_parse' : 'model_timeout');
      retryable = true;
      if (attempts < 2 && now() + BANTAY_CHAT_TIMEOUT_MS < deadline) {
        await sleep(
          BANTAY_CHAT_RETRY_MIN_MS +
            Math.floor(
              Math.random() * (BANTAY_CHAT_RETRY_MAX_MS - BANTAY_CHAT_RETRY_MIN_MS + 1)
            )
        );
        continue;
      }
      return { text: null, attempts, blocked: false, retryable: true };
    }
  }
  return { text: null, attempts, blocked: false, retryable, retryStatus };
}

/** Map an approved article id to the server-owned topic used for actions. */
function articleTopic(id: string): BantayChatTopic {
  if (id === 'password-change') return 'password_change';
  if (id === 'lock-account') return 'account_lock';
  if (id === 'unlock-account') return 'account_lock';
  if (id === 'daily-limit') return 'limit';
  if (id === 'risk-challenge') return 'security_context';
  if (id === 'new-device') return 'device';
  if (id === 'hide-balance') return 'hide_balance';
  if (id === 'report-not-me') return 'security_context';
  if (id === 'two-step') return 'two_step';
  if (id === 'freeze-card') return 'card_freeze';
  if (id === 'update-details') return 'update_details';
  if (id === 'safety-tips') return 'safety';
  return 'unknown';
}

/** Validate JWT, quota and every provider call; never call money or settings RPCs. */
export async function handleBantayChat(deps: BantayChatDeps): Promise<BantayChatResult> {
  const now = deps.now ?? Date.now;
  const startedMs = now();
  const log =
    deps.log ?? ((entry: Record<string, unknown>) => console.info(JSON.stringify(entry)));
  const usedSteps: BantayChatStep[] = [];
  const emitStep = async (step: BantayChatStep): Promise<void> => {
    // Record server-side work even when no progress listener is attached:
    // `used_steps` describes this answer, not the transport stream.
    if (!usedSteps.includes(step)) usedSteps.push(step);
    if (!deps.onStep) return;
    try {
      await deps.onStep(Object.freeze({ step }));
    } catch {
      // Progress is optional; a failed or disconnected stream must not alter
      // quota, validation, fallback or answer handling.
      return;
    }
  };

  const messageCheck = checkChatMessage(
    isRecord(deps.body) ? deps.body.message : undefined
  );
  if (!messageCheck.ok) return { status: 400, body: { error: 'Invalid request' } };
  const originalMessage = messageCheck.message;
  const redactedMessage = redactChatMessage(originalMessage);
  const detectedLanguage = detectChatLanguage(originalMessage);
  let answerLanguage: BantayChatLanguage = detectedLanguage;
  const proposedSession = checkChatSessionId(
    isRecord(deps.body) ? deps.body.session_id : undefined
  );
  // Privacy preference is app-local and sent explicitly by the app. An absent
  // or invalid flag leaves the app's default (amounts visible) unchanged.
  const hideBalance = isRecord(deps.body) && deps.body.hide_balance === true;

  const auth = await deps.caller.auth.getUser(deps.jwt);
  if (auth.error || !auth.data?.user?.id) {
    return { status: 401, body: { error: 'Unauthorized' } };
  }
  const userId = auth.data.user.id;

  const opened = await deps.service.rpc('bantay_chat_open_session', {
    p_user_id: userId,
    p_existing: proposedSession,
  });
  const sessionId =
    typeof opened.data === 'string' ? opened.data : (proposedSession ?? '');
  if (opened.error || !sessionId) {
    await log({
      function: 'bantay-chat',
      request_id: requestId(startedMs),
      outcome: 'fallback',
      model_id: BANTAY_CHAT_MODEL_ID,
      latency_ms: now() - startedMs,
      attempts: 0,
      action_ids: [],
      user_key: await hashedUserKey(userId),
    });
    return fallback(sessionId, undefined, answerLanguage);
  }

  const quota = await deps.service.rpc('bantay_chat_check_quota', { p_user_id: userId });
  const quotaData = isRecord(quota.data) ? quota.data : null;
  const reason =
    quotaData && typeof quotaData.reason === 'string'
      ? (quotaData.reason as BantayChatLimitReason)
      : undefined;
  const validReason: BantayChatLimitReason | undefined =
    reason === 'daily_limit' || reason === 'rate_limited' || reason === 'chat_disabled'
      ? reason
      : undefined;
  if (
    quota.error ||
    !quotaData ||
    quotaData.allowed !== true ||
    typeof quotaData.quota_remaining !== 'number'
  ) {
    await log({
      function: 'bantay-chat',
      request_id: requestId(startedMs),
      outcome: 'rate_limited',
      model_id: BANTAY_CHAT_MODEL_ID,
      latency_ms: now() - startedMs,
      attempts: 0,
      action_ids: [],
      user_key: await hashedUserKey(userId),
    });
    return fallback(sessionId, validReason ?? 'chat_disabled', answerLanguage);
  }
  const remaining = quotaData.quota_remaining;

  let contextVersion = deps.contextVersion ?? null;
  if (!contextVersion && deps.service.from) {
    const config = await deps.service
      .from('bantay_chat_config')
      .select('context_version')
      .eq('id', true)
      .maybeSingle();
    if (
      !config.error &&
      isRecord(config.data) &&
      typeof config.data.context_version === 'string'
    ) {
      contextVersion = config.data.context_version;
    }
  }
  contextVersion ??= BANTAY_CHAT_CONTEXT_VERSION;

  const save = async (
    reply: string,
    actions: BantayChatActionId[],
    source: BantayChatSource
  ) => {
    const saved = await deps.service.rpc('bantay_chat_save_messages', {
      p_user_id: userId,
      p_session_id: sessionId,
      p_user_message: redactedMessage,
      p_reply: reply,
      p_actions: actions,
      p_source: source,
    });
    return !saved.error;
  };

  const finish = async (
    reply: string,
    actions: BantayChatActionId[],
    source: BantayChatSource,
    attempts: number,
    saved: boolean,
    cards: readonly BantayChatCard[] = [],
    detail?: string | null,
    topic?: BantayChatTopic
  ): Promise<BantayChatResult> => {
    await log({
      function: 'bantay-chat',
      request_id: requestId(startedMs),
      outcome: source,
      model_id: BANTAY_CHAT_MODEL_ID,
      latency_ms: now() - startedMs,
      attempts,
      action_ids: actions,
      user_key: await hashedUserKey(userId),
      language: answerLanguage,
      topic,
      saved,
    });
    return response(
      reply,
      actions,
      source,
      sessionId,
      remaining,
      cards,
      detail,
      undefined,
      answerLanguage,
      usedSteps,
      topic
    );
  };

  // Fixed, server-built answers are truthful even when the model would lie.
  // Identity and model transparency always win over persona or language style.
  if (isIdentityQuestion(originalMessage)) {
    const reply = localized(BANTAY_CHAT_IDENTITY_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'curated',
      0,
      await save(reply, [], 'curated'),
      [],
      null,
      'identity'
    );
  }
  if (isModelQuestion(originalMessage)) {
    const reply = localized(BANTAY_CHAT_MODEL_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'curated',
      0,
      await save(reply, [], 'curated'),
      [],
      null,
      'model_transparency'
    );
  }
  if (isPrivacyQuestion(originalMessage)) {
    // No lookup or card: this is a curated explanation of how lookups work.
    const reply = localized(BANTAY_CHAT_PRIVACY_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'curated',
      0,
      await save(reply, [], 'curated'),
      [],
      null,
      'app_navigation'
    );
  }
  if (isGreeting(originalMessage)) {
    const reply = localized(BANTAY_CHAT_GREETING_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'curated',
      0,
      await save(reply, [], 'curated'),
      [],
      null,
      'greeting'
    );
  }
  if (isAbusiveMessage(originalMessage)) {
    const reply = localized(BANTAY_CHAT_ABUSE_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'curated',
      0,
      await save(reply, [], 'curated'),
      [],
      null,
      'abuse'
    );
  }

  // Narrow deterministic guard: only explicit imperatives and injection.
  // Informational "how/unsaon/paano" questions always reach classification.
  const guard = detectChatPreRefusal(originalMessage);
  if (guard) {
    const outOfScope = guard === 'out_of_scope';
    const reply = outOfScope
      ? localized(BANTAY_CHAT_OUT_OF_SCOPE_ANSWERS, answerLanguage)
      : guard === 'other_user'
        ? localized(BANTAY_CHAT_OTHER_USER_ANSWERS, answerLanguage)
        : localized(BANTAY_CHAT_REFUSAL_ANSWERS, answerLanguage);
    const source: BantayChatSource = outOfScope ? 'curated' : 'refusal';
    const topic: BantayChatTopic = outOfScope ? 'out_of_scope' : 'unsafe';
    return finish(reply, [], source, 0, await save(reply, [], source), [], null, topic);
  }

  // The server, never the model, decides on at most one read-only lookup. It
  // runs only after JWT, body guards and the quota/global-reserve gate pass.
  const lookup = classifyChatLookup(redactedMessage);
  let card: BantayChatCard | null = null;
  let preReserved = false;
  if (lookup) {
    const reservation = await deps.service.rpc('bantay_chat_reserve_model_call', {
      p_user_id: userId,
    });
    if (
      reservation.error ||
      !isRecord(reservation.data) ||
      reservation.data.allowed !== true
    ) {
      const reply = localized(BANTAY_CHAT_FALLBACK_ANSWERS, answerLanguage);
      return finish(reply, [], 'fallback', 0, await save(reply, [], 'fallback'));
    }
    preReserved = true;
    card = await loadLookupCard(deps, lookup, userId, hideBalance, now());
    if (card) await emitStep(BANTAY_CHAT_LOOKUP_STEPS[lookup]);
  }

  const cache = deps.cache ?? createChatArticleCache();
  const article = findChatArticle(originalMessage, answerLanguage);
  if (article) {
    await emitStep('checking_guide');
    const articleCard = article.card === lookup ? card : null;
    const articleCards = articleCard ? [articleCard] : [];
    const detail = chatArticleDetail(article, answerLanguage);
    await emitStep('writing');
    const cardPresent = articleCard !== null;
    const key = chatArticleCacheKey(article, answerLanguage, contextVersion, cardPresent);
    const cached = cache.get(key);
    const reply = cached ?? chatArticleText(article, answerLanguage, cardPresent);
    if (!cached) cache.set(key, reply);
    const actions: BantayChatActionId[] = article.action ? [article.action] : [];
    const topic = articleTopic(article.id);
    // A paired server-built card is the primary answer; the article only supplies
    // its caption. This keeps "Your account data" attribution truthful.
    const source: BantayChatSource = articleCard ? 'card' : 'article';
    return finish(
      reply,
      actions,
      source,
      0,
      await save(reply, actions, source),
      articleCards,
      detail,
      topic
    );
  }

  const [timeline, settings, devices, history] = await Promise.all([
    deps.caller.rpc('get_security_timeline', { p_limit: 5 }),
    deps.caller.rpc('get_security_settings'),
    deps.caller
      .from('user_devices')
      .select('trusted,last_seen_at,first_seen_at')
      .order('last_seen_at', { ascending: false })
      .limit(5),
    deps.service.rpc('bantay_chat_load_history', {
      p_session_id: sessionId,
      p_user_id: userId,
      p_limit: BANTAY_CHAT_HISTORY_LIMIT,
    }),
  ]);

  const historyRows = Array.isArray(history.data) ? history.data : [];
  const conversationHistory = sanitizeChatHistory(historyRows);
  const lastUserText = [...historyRows]
    .reverse()
    .find(
      (row) => isRecord(row) && row.role === 'user' && typeof row.content === 'string'
    );
  const previousLanguage =
    lastUserText && isRecord(lastUserText) && typeof lastUserText.content === 'string'
      ? detectChatLanguage(lastUserText.content)
      : null;
  answerLanguage = inheritLanguageHint(originalMessage, previousLanguage);

  const masked = buildChatMaskedContext(
    Array.isArray(timeline.data) ? timeline.data : [],
    isRecord(settings.data) ? settings.data : null,
    Array.isArray(devices.data) ? devices.data : []
  );
  const maskedContextUsed =
    /\b(alert|alerts|payment|checked|challenge|device|sign.?in|security|lock|unlocked|suspicious|report|safe)\b|(ngano|gi-check|alert|device|security|lock)/i.test(
      originalMessage
    ) &&
    Boolean(
      masked.events.length ||
      masked.locked ||
      masked.device_count_band !== 'none' ||
      masked.limits.limit_band !== 'none'
    );
  if (maskedContextUsed) await emitStep('reading_alerts');
  const payload = JSON.stringify({
    user_message: redactedMessage,
    language_hint: answerLanguage,
    conversation_history: conversationHistory,
    masked_context: masked,
    account_facts: card ? buildAccountFacts(card, hideBalance, now()) : {},
    hide_balance: hideBalance,
    approved_articles: [],
  });

  await emitStep('writing');
  if (!deps.apiKey) {
    const reply = localized(BANTAY_CHAT_FALLBACK_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'fallback',
      0,
      await save(reply, [], 'fallback'),
      card ? [card] : []
    );
  }

  const provider = await requestProvider(
    deps,
    userId,
    payload,
    deps.apiKey,
    startedMs,
    preReserved
  );
  if (provider.blocked) {
    const reply = localized(BANTAY_CHAT_FALLBACK_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'fallback',
      provider.attempts,
      await save(reply, [], 'fallback'),
      card ? [card] : []
    );
  }

  const parsed = provider.text ? parseChatModelOutput(provider.text) : null;
  if (provider.text && !parsed) deps.diagnostic?.('validator_parse');
  const validated = parsed
    ? validateChatModelOutputDetailed(parsed, {
        facts: masked.events[0]?.facts ?? NEUTRAL_CHAT_FACTS,
        allowedAmounts: allowedAmountFacts(card),
        allowedSuffixes: allowedMaskedSuffixes(card),
        allowedDates: allowedDateFacts(card),
        hideBalance,
        languageHint: answerLanguage,
      })
    : null;
  if (validated && !validated.valid) {
    deps.diagnostic?.(`validator_${validated.reason}`);
  }
  if (!validated || !validated.valid) {
    const reply = localized(BANTAY_CHAT_FALLBACK_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'fallback',
      provider.attempts,
      await save(reply, [], 'fallback'),
      card ? [card] : []
    );
  }

  const result = validated;
  const noMatch =
    result.topic === 'unknown' ||
    result.reply === BANTAY_CHAT_NO_ARTICLE_REPLY ||
    /^(i don't have a guide|wala akong guide|wala koy guide)/i.test(result.reply);
  if (noMatch) {
    const reply = localized(BANTAY_CHAT_NO_MATCH_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'curated',
      provider.attempts,
      await save(reply, [], 'curated'),
      card ? [card] : [],
      null,
      result.topic
    );
  }
  if (result.refused) {
    const reply =
      result.topic === 'out_of_scope'
        ? localized(BANTAY_CHAT_OUT_OF_SCOPE_ANSWERS, answerLanguage)
        : localized(BANTAY_CHAT_REFUSAL_ANSWERS, answerLanguage);
    return finish(
      reply,
      [],
      'refusal',
      provider.attempts,
      await save(reply, [], 'refusal'),
      [],
      null,
      result.topic
    );
  }

  let actions = actionsForTopic(result.topic);
  if (result.topic === 'app_navigation') {
    if (/\b(transfer|send money|magpadala)\b/i.test(originalMessage))
      actions = ['open_transfer'];
    else if (/\b(bills|pay bills)\b/i.test(originalMessage)) actions = ['open_bills'];
    else if (/\b(schedules?|scheduled payments)\b/i.test(originalMessage))
      actions = ['open_schedules'];
    else if (/\b(activity|transactions?|recent)\b/i.test(originalMessage))
      actions = ['open_activity'];
  }
  if (result.topic === 'account_lookup_context' && /\bsee activity\b/i.test(result.reply))
    actions = ['open_activity'];

  const mentionsCard = /\b(card|here'?s your|ania ang imong limit)\b/i.test(result.reply);
  const source: BantayChatSource =
    card && result.topic === 'account_lookup_context' && mentionsCard ? 'card' : 'ai';
  return finish(
    result.reply,
    actions,
    source,
    provider.attempts,
    await save(result.reply, actions, source),
    card ? [card] : [],
    null,
    result.topic
  );
}
