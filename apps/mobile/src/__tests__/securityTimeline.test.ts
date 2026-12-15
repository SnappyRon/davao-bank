import { BANTAY_TEMPLATES } from '../utils/bantayTemplates';
import {
  ACTIONABLE_EVENT_WINDOW_MS,
  eventSummary,
  groupSecurityEvents,
  isEventActionable,
} from '../utils/securityTimeline';
import type { SecurityEvent } from '../hooks/usePhase8Contracts';

const event = (id: string, overrides: Partial<SecurityEvent> = {}): SecurityEvent => ({
  id,
  kind: 'new_device',
  severity: 'info',
  score: null,
  facts: null,
  explanation: 'Signed in from an unrecognized Android device in Davao City.',
  explanation_source: 'ai',
  status: 'open',
  related_transaction_id: null,
  created_at: new Date('2026-11-26T12:00:00Z').toISOString(),
  ...overrides,
});

describe('security timeline actionability', () => {
  const now = new Date('2026-11-26T12:30:00Z').getTime();

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(now) });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('uses the short kind template for row summaries, never the stored AI text', () => {
    expect(eventSummary(event('evt'))).toContain('A new device signed in');
    expect(eventSummary(event('evt'))).not.toContain('unrecognized Android device');
  });

  it('treats unresolved open events as actionable and resolved ones as history', () => {
    expect(isEventActionable(event('evt'), [event('evt')], now)).toBe(true);
    expect(
      isEventActionable(
        event('evt', { status: 'confirmed_me' }),
        [event('evt', { status: 'confirmed_me' })],
        now
      )
    ).toBe(false);
    expect(
      isEventActionable(
        event('evt', { status: 'reported_not_me' }),
        [event('evt', { status: 'reported_not_me' })],
        now
      )
    ).toBe(false);
  });

  it('expires two-step and device events after 24 hours', () => {
    const stale = event('evt', {
      created_at: new Date(now - ACTIONABLE_EVENT_WINDOW_MS).toISOString(),
    });
    expect(isEventActionable(stale, [stale], now)).toBe(false);
  });

  it('does not flag a lock event resolved by a later unlock', () => {
    const lock = event('lock', {
      kind: 'account_locked',
      created_at: new Date(now - 60_000).toISOString(),
    });
    const laterUnlock = event('unlock', {
      kind: 'account_unlocked',
      created_at: new Date(now - 30_000).toISOString(),
    });
    expect(isEventActionable(lock, [lock, laterUnlock], now)).toBe(false);
    expect(isEventActionable(lock, [lock], now)).toBe(true);
  });

  it('never shows amount bands in collapsed summaries', () => {
    const payment = event('pay', {
      kind: 'risky_payment_challenged',
      facts: { amount_band: '5000_10000', payee_suffix: '1234' },
      explanation: null,
      explanation_source: null,
    });
    expect(eventSummary(payment)).toBe(
      'A payment to •• 1234 needed extra confirmation. No money was sent until you confirmed it.'
    );
    expect(eventSummary(payment)).not.toMatch(/₱|under|about|over/);
  });

  it('never puts amount bands in any generated Bantay template', () => {
    const facts = {
      amount_band: 'over_10000',
      amount_centavos: 2500000,
      payee_suffix: '1234',
    };
    for (const template of Object.values(BANTAY_TEMPLATES)) {
      const copy = template(facts);
      expect(copy).not.toMatch(/₱|under|about|over|1,000|5,000|10,000/);
    }
  });

  it('strips stored amount bands from expanded explanations too', () => {
    const payment = event('stored', {
      kind: 'risky_payment_challenged',
      explanation: 'A payment of about ₱5,000–₱10,000 to •• 1234 needed one more check.',
      explanation_source: 'ai',
    });
    const [group] = groupSecurityEvents([payment]);
    expect(group.explanation).toBe('A payment to •• 1234 needed one more check.');
    expect(group.explanation).not.toMatch(/₱|under|about|over/);
  });

  it('groups actionable same-kind events in the attention section', () => {
    const base = new Date('2026-11-26T12:00:00Z').getTime();
    const events = [
      event('mfa-1', { kind: 'mfa_changed', created_at: new Date(base).toISOString() }),
      event('mfa-2', {
        kind: 'mfa_changed',
        created_at: new Date(base - 60_000).toISOString(),
      }),
    ];
    const groups = groupSecurityEvents(events);
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe('Two-step verification updated ×2');
    expect(groups[0].needsAttention).toBe(true);
    expect(groups[0].summary).not.toContain('unrecognized Android device');
  });
});
