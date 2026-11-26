/**
 * Davao Bank — Phase 8K Bantay drill core.
 *
 * Pure, dependency-free rules shared by the local console and its unit tests.
 * No secrets, no clients and no network calls live in this module.
 */

export const ALLOWED_TARGETS = [
  'test-customer-a@davaobank.ph',
  'test-customer-b@davaobank.ph',
] as const;

/**
 * Demo accounts are never available by default. They are literal addresses:
 * no environment variable can rename or add to this list.
 */
export const DEMO_TARGETS = ['customer1@davaobank.ph', 'customer2@davaobank.ph'] as const;

export type TestTarget = (typeof ALLOWED_TARGETS)[number];
export type DemoTarget = (typeof DEMO_TARGETS)[number];
export type DrillTarget = TestTarget | DemoTarget;

export const TARGET_GUARD_MESSAGE =
  'NOT VERIFIED — drill target must be test-customer-a@davaobank.ph or test-customer-b@davaobank.ph';

export const DEMO_WARNING_TEXT =
  'This freezes a real demo account and signs it out everywhere. Reset unlocks it.';

export const VERIFIED_AUTHENTICATOR_MESSAGE =
  'NOT VERIFIED — demo account has a verified authenticator; drill refused.';

export function demoConfirmMessage(target: DrillTarget | string): string {
  return `NOT VERIFIED — type ${demoLocalPart(target)} to confirm the demo account target.`;
}

/** Only the literal opt-in value enables demo targets; no env file is read. */
export function demoOptInEnabled(value: unknown): boolean {
  return value === '1';
}

export function isTestTarget(value: unknown): value is TestTarget {
  return (
    typeof value === 'string' && (ALLOWED_TARGETS as readonly string[]).includes(value)
  );
}

export function isDemoTarget(value: unknown): value is DemoTarget {
  return typeof value === 'string' && (DEMO_TARGETS as readonly string[]).includes(value);
}

export function demoLocalPart(target: DrillTarget | string): string {
  const at = target.indexOf('@');
  return at > 0 ? target.slice(0, at) : '';
}

export type GuardOptions = { allowDemo?: boolean; confirm?: unknown };

export type GuardResult =
  { ok: true; target: DrillTarget } | { ok: false; reason: string };

/**
 * The allow-list is literal: an env override of either test address refuses the
 * run. Demo targets need the explicit opt-in and the typed local part. Admin
 * and every other address are always refused with the original message.
 */
export function guardDrillTarget(
  requested: unknown,
  resolvedA: unknown,
  resolvedB: unknown,
  options: GuardOptions = {}
): GuardResult {
  if (resolvedA !== ALLOWED_TARGETS[0] || resolvedB !== ALLOWED_TARGETS[1]) {
    return { ok: false, reason: TARGET_GUARD_MESSAGE };
  }
  if (isTestTarget(requested)) {
    return { ok: true, target: requested };
  }
  if (isDemoTarget(requested)) {
    if (!options.allowDemo) {
      return { ok: false, reason: TARGET_GUARD_MESSAGE };
    }
    const confirmation =
      typeof options.confirm === 'string' ? options.confirm.trim() : '';
    if (confirmation !== demoLocalPart(requested)) {
      return { ok: false, reason: demoConfirmMessage(requested) };
    }
    return { ok: true, target: requested };
  }
  return { ok: false, reason: TARGET_GUARD_MESSAGE };
}

export type MfaFactorView = { status?: unknown; factor_type?: unknown };

/** Read-only preflight: an existing verified authenticator is never touched. */
export function guardDemoFactors(factors: readonly MfaFactorView[]): ParseResult<true> {
  const verified = factors.some(
    (factor) =>
      factor?.status === 'verified' &&
      (factor.factor_type === undefined ||
        factor.factor_type === null ||
        factor.factor_type === 'totp')
  );
  return verified
    ? { ok: false, reason: VERIFIED_AUTHENTICATOR_MESSAGE }
    : { ok: true, value: true };
}

export const STEP_IDS = [1, 2, 3, 4, 5] as const;

export const STEP_NAMES: Record<number, string> = {
  1: 'Failed password sign-ins',
  2: 'New-device sign-in',
  3: 'Wrong TOTP codes',
  4: 'Large transfer to a new payee',
  5: 'RLS probes',
};

export type ParseResult<T> = { ok: true; value: T } | { ok: false; reason: string };

export function parseSteps(input: unknown): ParseResult<number[]> {
  if (input === undefined || input === null || input === '') {
    return { ok: true, value: [...STEP_IDS] };
  }
  if (!Array.isArray(input)) {
    return { ok: false, reason: 'Steps must be a list of 1..5.' };
  }
  const steps = new Set<number>();
  for (const entry of input) {
    const value = typeof entry === 'string' ? Number(entry) : entry;
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      !STEP_IDS.includes(value as (typeof STEP_IDS)[number])
    ) {
      return { ok: false, reason: 'Steps must be a subset of 1..5.' };
    }
    steps.add(value);
  }
  return { ok: true, value: [...steps].sort((a, b) => a - b) };
}

/**
 * Server-side step selection. The page is untrusted: only ids parsed from its
 * command are allowed through, in fixed numeric order.
 */
export function selectDrillSteps(
  steps: readonly DrillStep[],
  selectedIds: readonly number[]
): DrillStep[] {
  const selected = new Set(selectedIds);
  return steps.filter((step) => selected.has(step.id)).sort((a, b) => a.id - b.id);
}

export type Intensity = 'standard' | 'minimal';

export function parseIntensity(input: unknown): ParseResult<Intensity> {
  if (input === undefined || input === null || input === '') {
    return { ok: true, value: 'standard' };
  }
  if (input === 'standard' || input === 'minimal') {
    return { ok: true, value: input };
  }
  return { ok: false, reason: 'Intensity must be Standard or Minimal.' };
}

export type DrillCommand = 'start' | 'pause' | 'resume' | 'stop' | 'reset';

export function parseCommand(input: unknown): ParseResult<DrillCommand> {
  const allowed: DrillCommand[] = ['start', 'pause', 'resume', 'stop', 'reset'];
  if (typeof input === 'string' && allowed.includes(input as DrillCommand)) {
    return { ok: true, value: input as DrillCommand };
  }
  return { ok: false, reason: 'Unknown console command.' };
}

export type DrillStatus =
  'idle' | 'running' | 'paused' | 'stopped' | 'frozen' | 'resetting' | 'not verified';

export const STATUS_LABELS: Record<Exclude<DrillStatus, 'running'>, string> = {
  idle: 'Idle',
  paused: 'Paused',
  stopped: 'Stopped',
  frozen: 'Frozen by Bantay',
  resetting: 'Resetting',
  'not verified': 'Not verified',
};

export function statusLabel(status: DrillStatus, activeStep?: number | null): string {
  if (status === 'running') return `Attacking step ${activeStep ?? 1} of 5`;
  return STATUS_LABELS[status];
}

export function canStart(status: DrillStatus): boolean {
  return status === 'idle' || status === 'stopped' || status === 'not verified';
}

/** Server-side state machine; the page only sends commands. */
export function transition(
  status: DrillStatus,
  command: DrillCommand
): ParseResult<DrillStatus> {
  if (command === 'start' && canStart(status)) return { ok: true, value: 'running' };
  if (command === 'pause' && status === 'running') return { ok: true, value: 'paused' };
  if (command === 'resume' && status === 'paused') return { ok: true, value: 'running' };
  if (command === 'stop' && ['running', 'paused', 'frozen'].includes(status)) {
    return { ok: true, value: 'stopped' };
  }
  if (command === 'reset' && status !== 'resetting') {
    return { ok: true, value: 'resetting' };
  }
  return { ok: false, reason: `Command ${command} is not valid while ${status}.` };
}

export type StepResultStatus =
  'attempted' | 'blocked' | 'signal recorded' | 'error' | 'skipped';

export type StepResult = {
  id: number;
  name: string;
  status: StepResultStatus;
  detail: string;
  /** Safe, short error code for the timeline (for example "401 unauthorized"). */
  code?: string;
  requests: number;
  at: string;
};

export type StepOutcome = {
  status: StepResultStatus;
  detail: string;
};

export type StepContext = {
  signal: AbortSignal;
  /** Steps call this before each request so Pause is honoured inside a step. */
  waitIfPaused: () => Promise<void>;
};

export type DrillStep = {
  id: number;
  name: string;
  requests: number;
  run: (context: StepContext) => Promise<StepOutcome>;
};

export type RunnerControl = {
  signal: AbortSignal;
  isStopped: () => boolean;
  isPaused?: () => boolean;
  waitForResume?: () => Promise<void>;
  maxTotalRequests: number;
  maxRequestsPerStep: number;
  onStepStart?: (step: DrillStep) => void;
  /** Awaited so read-only observation can detect a freeze before the next step. */
  onResult?: (result: StepResult, requestsUsed: number) => void | Promise<void>;
  now?: () => string;
  maxStepMs?: number;
};

export type RunSummary = {
  status: 'completed' | 'stopped' | 'aborted' | 'cap-exceeded' | 'error';
  results: StepResult[];
  requests: number;
};

/** Never exposes raw backend text to the page. */
export function safeError(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : '';
  const lower = raw.toLowerCase();
  if (lower.includes('abort')) return 'Stopped by owner.';
  if (lower.includes('timed out') || lower.includes('timeout')) {
    return 'Step timed out. No further action taken.';
  }
  if (lower.includes('not verified') && lower.includes('deployment absent')) {
    return 'NOT VERIFIED — deployment absent.';
  }
  if (lower.includes('not verified')) return 'NOT VERIFIED — precondition not met.';
  if (lower.includes('locked')) return 'Blocked by Bantay account lock.';
  if (lower.includes('confirmation required')) {
    return 'Risk challenge raised. No money moved.';
  }
  if (
    lower.includes('permission denied') ||
    lower.includes('insufficient privilege') ||
    lower.includes('jwt') ||
    lower.includes('admin privilege')
  ) {
    return 'Permission denied.';
  }
  if (lower.includes('fetch') || lower.includes('network')) {
    return 'Network unavailable. Nothing was sent.';
  }
  return 'Request failed. Details withheld.';
}

const SAFE_TOKENS: Record<string, string> = {
  '400': 'bad request',
  '401': 'unauthorized',
  '403': 'forbidden',
  '404': 'not found',
  '405': 'method not allowed',
  '429': 'rate limited',
  '500': 'server error',
  '502': 'bad gateway',
  '503': 'unavailable',
};

function safeToken(value: unknown): string | null {
  if (typeof value === 'number' && Number.isInteger(value)) return String(value);
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > 64 || !/^[A-Za-z0-9_.:-]+$/.test(text)) return null;
  return text;
}

function safeReason(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const lower = value.toLowerCase();
  const known = [
    'unauthorized',
    'forbidden',
    'not found',
    'bad request',
    'method not allowed',
    'rate limited',
    'server error',
    'network unavailable',
    'fetch failed',
    'invalid request',
    'function not configured',
    'permission denied',
    'locked',
    'timed out',
    'timeout',
  ];
  return known.find((word) => lower.includes(word)) ?? null;
}

/** A short, non-secret error label for the timeline, never raw backend text. */
export function errorCode(error: unknown): string | null {
  const record: Record<string, unknown> =
    typeof error === 'object' && error !== null ? (error as Record<string, unknown>) : {};
  const context: Record<string, unknown> =
    typeof record.context === 'object' && record.context !== null
      ? (record.context as Record<string, unknown>)
      : {};
  const status = safeToken(record.status ?? context.status);
  const code = safeToken(record.code ?? context.code);
  const rawName = safeToken(record.name);
  const name = rawName && rawName.toLowerCase() !== 'error' ? rawName : null;
  const reason = safeReason(record.message ?? context.message);

  if (status) {
    return `${status} ${SAFE_TOKENS[status] ?? reason ?? code ?? name ?? 'error'}`;
  }
  if (code && reason) return `${code} ${reason}`;
  return code ?? reason ?? name;
}

/**
 * Redact terminal-only diagnostics. Emails, JWT/API-key shapes and key=value
 * secrets are replaced; headers and request bodies are never passed in.
 */
export function redactDiagnostic(value: unknown): string {
  const raw =
    typeof value === 'string'
      ? value
      : value === null || value === undefined
        ? ''
        : JSON.stringify(value);
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[token]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(
      /\b(password|passwd|pwd|secret|token|apikey|api_key|authorization|cookie|key)\s*[=:]\s*["']?[^,\s}]+/gi,
      '$1=[redacted]'
    )
    .replace(/\b[0-9a-f]{32,}\b/gi, '[redacted]')
    .slice(0, 300);
}

export function manilaTime(date = new Date()): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Sequential step runner: no concurrency, no retries, fixed caps. Pause is
 * honoured before the next step; Stop/abort prevents any further step or
 * observation call.
 */
export async function runDrillSteps(
  steps: DrillStep[],
  control: RunnerControl
): Promise<RunSummary> {
  const results: StepResult[] = [];
  let requests = 0;
  let hadError = false;
  const ordered = [...steps].sort((a, b) => a.id - b.id);
  const stopped = () => control.signal.aborted || control.isStopped();

  for (const step of ordered) {
    if (stopped()) return { status: 'stopped', results, requests };
    if (control.isPaused?.() && control.waitForResume) {
      await control.waitForResume();
      if (stopped()) return { status: 'stopped', results, requests };
    }
    if (step.requests > control.maxRequestsPerStep) {
      results.push({
        id: step.id,
        name: step.name,
        status: 'error',
        detail: 'Request cap exceeded for this step.',
        requests: 0,
        at: (control.now ?? manilaTime)(),
      });
      return { status: 'cap-exceeded', results, requests };
    }
    if (requests + step.requests > control.maxTotalRequests) {
      results.push({
        id: step.id,
        name: step.name,
        status: 'error',
        detail: 'Total request cap exceeded.',
        requests: 0,
        at: (control.now ?? manilaTime)(),
      });
      return { status: 'cap-exceeded', results, requests };
    }

    control.onStepStart?.(step);
    const stepController = new AbortController();
    const onGlobalAbort = () => stepController.abort(control.signal.reason);
    control.signal.addEventListener('abort', onGlobalAbort, { once: true });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stepController.abort(new Error('Step timed out after 45 seconds'));
    }, control.maxStepMs ?? 45_000);
    const waitIfPaused = async () => {
      if (stepController.signal.aborted || stopped()) {
        throw stepController.signal.reason ?? new DOMException('Aborted', 'AbortError');
      }
      if (control.isPaused?.() && control.waitForResume) {
        await control.waitForResume();
        if (stopped()) throw new DOMException('Aborted', 'AbortError');
      }
    };

    let outcome: StepOutcome;
    let code: string | undefined;
    try {
      outcome = await step.run({ signal: stepController.signal, waitIfPaused });
    } catch (error) {
      outcome = { status: 'error', detail: safeError(error) };
      code = errorCode(error) ?? undefined;
    } finally {
      clearTimeout(timer);
      control.signal.removeEventListener('abort', onGlobalAbort);
    }
    if (timedOut) {
      const timeout = new Error('Step timed out');
      outcome = { status: 'error', detail: safeError(timeout) };
      code = errorCode(timeout) ?? undefined;
    }

    requests += step.requests;
    const result: StepResult = {
      id: step.id,
      name: step.name,
      status: outcome.status,
      detail: outcome.detail,
      ...(code ? { code } : {}),
      requests: step.requests,
      at: (control.now ?? manilaTime)(),
    };
    results.push(result);
    await control.onResult?.(result, requests);
    if (stopped()) return { status: 'stopped', results, requests };
    if (outcome.status === 'error') hadError = true;
  }
  return { status: hadError ? 'error' : 'completed', results, requests };
}
