/**
 * Davao Bank — Bantay chat progress-stream wire format (Phase 8 · Stage 8P).
 *
 * Backend-only IDs and framing. Human-readable labels are app-owned; the
 * function never streams prompt text, event data, amounts, account numbers,
 * model names or curated-KB content in a step frame.
 */

export const BANTAY_CHAT_STEPS = [
  'reading_alerts',
  'checking_guide',
  'checking_activity',
  'checking_spending',
  'checking_limits',
  'checking_balance',
  'writing',
] as const;

export type BantayChatStep = (typeof BANTAY_CHAT_STEPS)[number];

/** The complete step frame payload: exactly one field, the step id. */
export type BantayChatStepData = Readonly<{ step: BantayChatStep }>;

export type BantayChatStreamEvent = 'step' | 'answer' | 'error';

export function isBantayChatStep(value: unknown): value is BantayChatStep {
  return (BANTAY_CHAT_STEPS as readonly unknown[]).includes(value);
}

/** One Server-Sent Event frame. `data` is JSON-encoded, never raw model text. */
export function formatBantayChatSSE(event: BantayChatStreamEvent, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function formatBantayChatStep(step: BantayChatStep): string {
  return formatBantayChatSSE('step', { step } satisfies BantayChatStepData);
}
