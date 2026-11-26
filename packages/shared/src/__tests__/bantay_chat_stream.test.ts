import {
  BANTAY_CHAT_STEPS,
  formatBantayChatSSE,
  formatBantayChatStep,
  isBantayChatStep,
} from '../bantay/chatStream';

function frames(text: string): Array<{ event: string; data: unknown }> {
  return text
    .trimEnd()
    .split('\n\n')
    .map((block) => {
      const [eventLine, dataLine] = block.split('\n');
      return {
        event: eventLine!.slice('event: '.length),
        data: JSON.parse(dataLine!.slice('data: '.length)) as unknown,
      };
    });
}

describe('Bantay chat SSE wire format', () => {
  it('limits step ids to the frozen contract values', () => {
    expect([...BANTAY_CHAT_STEPS]).toEqual([
      'reading_alerts',
      'checking_guide',
      'checking_activity',
      'checking_spending',
      'checking_limits',
      'checking_balance',
      'writing',
    ]);
    expect(BANTAY_CHAT_STEPS.every(isBantayChatStep)).toBe(true);
    expect(isBantayChatStep('checking_guide ')).toBe(false);
    expect(isBantayChatStep('password')).toBe(false);
  });

  it('frames a step with only the step id', () => {
    const text = formatBantayChatStep('reading_alerts');
    expect(text).toBe('event: step\ndata: {"step":"reading_alerts"}\n\n');
    expect(frames(text)).toEqual([{ event: 'step', data: { step: 'reading_alerts' } }]);
    const data = frames(text)[0]!.data as Record<string, unknown>;
    expect(Object.keys(data)).toEqual(['step']);
    expect(JSON.stringify(data)).not.toMatch(/password|₱|account|GEMINI|guide text/i);
  });

  it('frames the final answer and error with the existing payload shapes', () => {
    const answer = formatBantayChatSSE('answer', {
      reply: 'ok',
      actions: [],
      source: 'article',
      session_id: 'session',
      quota_remaining: 27,
    });
    const error = formatBantayChatSSE('error', { error: 'Invalid request' });
    expect(frames(answer)).toEqual([
      {
        event: 'answer',
        data: {
          reply: 'ok',
          actions: [],
          source: 'article',
          session_id: 'session',
          quota_remaining: 27,
        },
      },
    ]);
    expect(frames(error)).toEqual([
      { event: 'error', data: { error: 'Invalid request' } },
    ]);
  });

  it('carries the server-owned language and used steps in an answer frame', () => {
    const answer = formatBantayChatSSE('answer', {
      reply: 'ok',
      actions: ['open_change_password'],
      source: 'curated',
      language: 'cebuano',
      used_steps: [],
      session_id: 'session',
      quota_remaining: 27,
    });
    expect(frames(answer)).toEqual([
      {
        event: 'answer',
        data: {
          reply: 'ok',
          actions: ['open_change_password'],
          source: 'curated',
          language: 'cebuano',
          used_steps: [],
          session_id: 'session',
          quota_remaining: 27,
        },
      },
    ]);
  });
});
