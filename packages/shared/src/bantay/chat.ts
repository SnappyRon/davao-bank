/**
 * Phase 8 · Stage 8O — Bantay AI chat client.
 *
 * Framework-neutral transport client for the `bantay-chat` Edge Function. The
 * request/response shape follows docs/specs/phase-8-bantay-chat-spec.md §2.2.
 * No provider key, prompt or chat history is ever handled here: the client only
 * sends a message plus the server-issued session id.
 */

export const BANTAY_CHAT_ACTION_IDS = [
  'open_bantay',
  'open_profile_security',
  'open_transfer',
  'open_activity',
  'open_bills',
  'open_schedules',
  'open_support',
] as const;

export type BantayChatActionId = (typeof BANTAY_CHAT_ACTION_IDS)[number];

/** Server-sent progress ids. Labels are app-owned, never sent by the server. */
export const BANTAY_CHAT_STEP_IDS = [
  'reading_alerts',
  'checking_guide',
  'writing',
] as const;
export type BantayChatStepId = (typeof BANTAY_CHAT_STEP_IDS)[number];

export type BantayChatSource = 'ai' | 'article' | 'fallback' | 'refusal';
export type BantayChatFailureReason =
  'invalid' | 'offline' | 'rate_limited' | 'daily_limit' | 'server';

export const BANTAY_CHAT_MAX_MESSAGE_LENGTH = 500;

export interface BantayChatRequest {
  message: string;
  session_id?: string;
}

export interface BantayChatResponse {
  reply: string;
  actions: BantayChatActionId[];
  source: BantayChatSource;
  session_id: string;
  /** 0 means the daily quota is exhausted; NaN means the server omitted it. */
  quota_remaining: number;
}

export type BantayChatResult =
  { ok: true; data: BantayChatResponse } | { ok: false; reason: BantayChatFailureReason };

/** Steps are returned in arrival order, de-duplicated, and never carry data. */
export type BantayChatStreamResult =
  | { ok: true; data: BantayChatResponse; steps: BantayChatStepId[] }
  | { ok: false; reason: BantayChatFailureReason; steps: BantayChatStepId[] };

/** A stream is either SSE text chunks or a plain JSON body (old clients). */
export interface BantayChatStreamResponse {
  ok: boolean;
  status?: number;
  contentType?: string | null;
  chunks?: AsyncIterable<string> | null;
  json?: string | null;
  error?: unknown | null;
}

/** Minimal transport shape so the shared client stays usable from RN and Deno. */
export interface BantayChatTransport {
  invoke(
    name: string,
    options: { body: Record<string, unknown> }
  ): Promise<{ data: unknown; error: unknown | null }>;
  rpc(
    name: string,
    params: Record<string, unknown>
  ): Promise<{ data: unknown; error: unknown | null }>;
  stream?(
    name: string,
    options: { body: Record<string, unknown>; headers: Record<string, string> }
  ): Promise<BantayChatStreamResponse>;
}

export interface BantayChatClient {
  /** Non-streaming path kept for old callers. */
  send(request: BantayChatRequest): Promise<BantayChatResult>;
  /** Requests SSE via Accept and reports only allow-listed step ids. */
  sendStreaming(
    request: BantayChatRequest,
    onStep?: (step: BantayChatStepId) => void
  ): Promise<BantayChatStreamResult>;
  clear(sessionId: string): Promise<boolean>;
}

const SOURCES: readonly BantayChatSource[] = ['ai', 'article', 'fallback', 'refusal'];

/** Avoids a control-character regex so lint stays clean and intent is explicit. */
function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

function isActionId(value: unknown): value is BantayChatActionId {
  return (
    typeof value === 'string' &&
    (BANTAY_CHAT_ACTION_IDS as readonly string[]).includes(value)
  );
}

function isStepId(value: unknown): value is BantayChatStepId {
  return (
    typeof value === 'string' &&
    (BANTAY_CHAT_STEP_IDS as readonly string[]).includes(value)
  );
}

/**
 * Only the allow-listed id survives. Unknown steps and every other field in a
 * step payload (prompt text, event data, amounts, KB content) are discarded.
 */
export function normalizeBantayChatStep(raw: unknown): BantayChatStepId | null {
  if (!raw || typeof raw !== 'object') return null;
  const step = (raw as { step?: unknown }).step;
  return isStepId(step) ? step : null;
}

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

interface SseEvent {
  event: string;
  data: string;
}

/** Incremental SSE parser: chunk boundaries may split any line. */
async function* parseSseEvents(chunks: AsyncIterable<string>): AsyncGenerator<SseEvent> {
  let buffer = '';
  let event = '';
  let data = '';

  const takeEvent = (): SseEvent | null => {
    if (!event && !data) return null;
    const next = { event, data };
    event = '';
    data = '';
    return next;
  };

  const handleLine = (line: string): SseEvent | null => {
    const normalized = line.endsWith('\r') ? line.slice(0, -1) : line;
    if (!normalized) return takeEvent();
    if (normalized.startsWith('event:')) {
      event = normalized.slice(6).trim();
    } else if (normalized.startsWith('data:')) {
      data += (data ? '\n' : '') + normalized.slice(5).trimStart();
    }
    return null;
  };

  for await (const chunk of chunks) {
    if (typeof chunk !== 'string') continue;
    buffer += chunk;
    let newline = buffer.indexOf('\n');
    while (newline !== -1) {
      const dispatched = handleLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      if (dispatched) yield dispatched;
      newline = buffer.indexOf('\n');
    }
  }
  if (buffer) {
    const dispatched = handleLine(buffer);
    if (dispatched) yield dispatched;
  }
  const final = takeEvent();
  if (final) yield final;
}

async function collectChunks(chunks: AsyncIterable<string>): Promise<string> {
  let text = '';
  for await (const chunk of chunks) {
    if (typeof chunk === 'string') text += chunk;
  }
  return text;
}

/** Trims and clamps the message before it leaves the device. */
export function normalizeBantayChatMessage(message: unknown): string | null {
  if (typeof message !== 'string') return null;
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > BANTAY_CHAT_MAX_MESSAGE_LENGTH) return null;
  if (hasControlCharacters(trimmed)) return null;
  return trimmed;
}

/**
 * Narrows an untrusted function payload to the frozen response contract. An
 * unknown action id or source is dropped/defaulted rather than rendered.
 */
export function normalizeBantayChatResponse(raw: unknown): BantayChatResponse | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.reply !== 'string' || !value.reply.trim()) return null;
  if (typeof value.session_id !== 'string' || !value.session_id) return null;

  const actions = Array.isArray(value.actions)
    ? value.actions.filter(isActionId).slice(0, 1)
    : [];
  const source = SOURCES.find((candidate) => candidate === value.source) ?? 'fallback';
  const quota =
    typeof value.quota_remaining === 'number' && Number.isFinite(value.quota_remaining)
      ? Math.max(0, Math.floor(value.quota_remaining))
      : Number.NaN;

  return {
    reply: value.reply,
    actions,
    source,
    session_id: value.session_id,
    quota_remaining: quota,
  };
}

/** Classifies transport failures without exposing raw provider/database text. */
export function classifyBantayChatError(error: unknown): BantayChatFailureReason {
  const details = (error ?? {}) as {
    status?: number;
    message?: string;
    code?: string;
    error?: string | { message?: string; code?: string };
  };
  const nested =
    typeof details.error === 'object' && details.error !== null ? details.error : {};
  const nestedMessage = typeof details.error === 'string' ? details.error : '';
  const message = String(
    details.message ||
      nested.message ||
      nestedMessage ||
      details.code ||
      nested.code ||
      ''
  ).toLowerCase();
  const status = details.status;

  if (/network|fetch|offline|connection|aborted/.test(message)) return 'offline';
  if (status === 429 || /rate.?limit|too many requests|per minute/.test(message)) {
    return 'rate_limited';
  }
  if (/daily|quota|limit reached/.test(message)) return 'daily_limit';
  return 'server';
}

function chatBody(request: BantayChatRequest): Record<string, unknown> | null {
  const message = normalizeBantayChatMessage(request?.message);
  if (!message) return null;
  const body: Record<string, unknown> = { message };
  if (typeof request?.session_id === 'string' && request.session_id) {
    body.session_id = request.session_id;
  }
  return body;
}

async function invokeChat(
  transport: BantayChatTransport,
  body: Record<string, unknown>
): Promise<BantayChatResult> {
  try {
    const { data, error } = await transport.invoke('bantay-chat', { body });
    if (error) return { ok: false, reason: classifyBantayChatError(error) };
    const response = normalizeBantayChatResponse(data);
    return response ? { ok: true, data: response } : { ok: false, reason: 'server' };
  } catch (error) {
    return { ok: false, reason: classifyBantayChatError(error) };
  }
}

export function createBantayChatClient(transport: BantayChatTransport): BantayChatClient {
  return {
    send(request: BantayChatRequest): Promise<BantayChatResult> {
      const body = chatBody(request);
      return body
        ? invokeChat(transport, body)
        : Promise.resolve({ ok: false, reason: 'invalid' });
    },

    async sendStreaming(
      request: BantayChatRequest,
      onStep?: (step: BantayChatStepId) => void
    ): Promise<BantayChatStreamResult> {
      const body = chatBody(request);
      if (!body) return { ok: false, reason: 'invalid', steps: [] };

      // Older transports keep the non-streaming path and report no steps.
      if (!transport.stream) {
        const result = await invokeChat(transport, body);
        return result.ok ? { ...result, steps: [] } : { ...result, steps: [] };
      }

      let stream: BantayChatStreamResponse;
      try {
        stream = await transport.stream('bantay-chat', {
          body,
          headers: { Accept: 'text/event-stream' },
        });
      } catch (error) {
        return { ok: false, reason: classifyBantayChatError(error), steps: [] };
      }
      if (!stream.ok) {
        const errorDetails =
          stream.error && typeof stream.error === 'object'
            ? (stream.error as Record<string, unknown>)
            : {};
        const reason = classifyBantayChatError({
          ...errorDetails,
          status: stream.status,
        });
        return { ok: false, reason, steps: [] };
      }

      const steps: BantayChatStepId[] = [];
      const recordStep = (step: BantayChatStepId) => {
        if (steps[steps.length - 1] === step) return;
        steps.push(step);
        onStep?.(step);
      };

      const isSse =
        Boolean(stream.chunks) &&
        (stream.contentType ?? '').includes('text/event-stream');
      if (!isSse) {
        // Old JSON response: keep working and surface no progress steps.
        const text =
          stream.json ?? (stream.chunks ? await collectChunks(stream.chunks) : '');
        const response = normalizeBantayChatResponse(safeJson(text));
        return response
          ? { ok: true, data: response, steps: [] }
          : { ok: false, reason: 'server', steps: [] };
      }

      try {
        for await (const event of parseSseEvents(stream.chunks!)) {
          if (event.event === 'step') {
            const step = normalizeBantayChatStep(safeJson(event.data));
            if (step) recordStep(step);
          } else if (event.event === 'answer') {
            const response = normalizeBantayChatResponse(safeJson(event.data));
            return response
              ? { ok: true, data: response, steps }
              : { ok: false, reason: 'server', steps };
          } else if (event.event === 'error') {
            const reason = classifyBantayChatError({
              ...((safeJson(event.data) as Record<string, unknown>) ?? {}),
              status: stream.status,
            });
            return { ok: false, reason, steps };
          }
        }
        return { ok: false, reason: 'server', steps };
      } catch (error) {
        return { ok: false, reason: classifyBantayChatError(error), steps };
      }
    },

    async clear(sessionId: string): Promise<boolean> {
      if (!sessionId) return false;
      try {
        const { error } = await transport.rpc('bantay_chat_clear', {
          p_session_id: sessionId,
        });
        return !error;
      } catch {
        return false;
      }
    },
  };
}
