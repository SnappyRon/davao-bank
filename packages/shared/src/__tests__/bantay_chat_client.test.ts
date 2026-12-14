import {
  BANTAY_CHAT_ACTION_IDS,
  BANTAY_CHAT_MAX_MESSAGE_LENGTH,
  BANTAY_CHAT_STEP_IDS,
  classifyBantayChatError,
  createBantayChatClient,
  normalizeBantayChatMessage,
  normalizeBantayChatResponse,
  type BantayChatTransport,
} from '../bantay/chat';

const ANSWER = {
  reply: 'Open Bantay to review your security.',
  actions: ['open_bantay'],
  source: 'ai',
  session_id: 'session-1',
  quota_remaining: 29,
};
const NORMALIZED_ANSWER = {
  reply: ANSWER.reply,
  actions: ['open_bantay'],
  source: 'ai',
  session_id: 'session-1',
  quota_remaining: 29,
};

const sse = (event: string, data: unknown) =>
  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

type TransportResult = { data: unknown; error: unknown | null };

function makeTransport(overrides: Partial<BantayChatTransport> = {}) {
  const invoke = jest.fn(
    async (
      _name: string,
      _options: { body: Record<string, unknown> }
    ): Promise<TransportResult> => ({
      data: {
        reply: 'Open Bantay to review your security.',
        actions: ['open_bantay'],
        source: 'ai',
        session_id: 'session-1',
        quota_remaining: 29,
      },
      error: null,
    })
  );
  const rpc = jest.fn(
    async (
      _name: string,
      _params: Record<string, unknown>
    ): Promise<TransportResult> => ({ data: null, error: null })
  );
  return { invoke, rpc, transport: { invoke, rpc, ...overrides } };
}

function makeStreamTransport(
  raw: string,
  options: { contentType?: string; status?: number } = {}
) {
  const base = makeTransport();
  const stream = jest.fn(
    async (
      _name: string,
      _options: { body: Record<string, unknown>; headers: Record<string, string> }
    ) => {
      async function* chunks(): AsyncGenerator<string> {
        // Deliberately split inside lines to exercise incremental parsing.
        for (let index = 0; index < raw.length; index += 17) {
          yield raw.slice(index, index + 17);
        }
      }
      return {
        ok: true,
        status: options.status,
        contentType: options.contentType ?? 'text/event-stream',
        chunks: chunks(),
      };
    }
  );
  return { stream, transport: { ...base.transport, stream } };
}

describe('Phase 8 · Stage 8O — Bantay chat shared client', () => {
  it('sends only the frozen request fields and returns a normalised response', async () => {
    const { invoke, transport } = makeTransport();
    const client = createBantayChatClient(transport);

    const result = await client.send({
      message: '  How do I lock my account?  ',
      session_id: 'session-1',
      history: 'client history is never accepted',
    } as never);

    expect(invoke).toHaveBeenCalledWith('bantay-chat', {
      body: { message: 'How do I lock my account?', session_id: 'session-1' },
    });
    expect(result).toEqual({
      ok: true,
      data: {
        reply: 'Open Bantay to review your security.',
        actions: ['open_bantay'],
        source: 'ai',
        session_id: 'session-1',
        quota_remaining: 29,
      },
    });
  });

  it('forwards only an explicit hide-balance flag with the frozen request fields', async () => {
    const { invoke, transport } = makeTransport();
    const client = createBantayChatClient(transport);
    expect(
      (await client.send({ message: "What's my balance?", hide_balance: true })).ok
    ).toBe(true);
    expect(invoke.mock.calls[0][1].body).toEqual({
      message: "What's my balance?",
      hide_balance: true,
    });
  });

  it('clamps untrusted cards and detail from a tampered function payload', () => {
    const response = normalizeBantayChatResponse({
      reply: 'Answer from the guide.',
      actions: [],
      source: 'ai',
      session_id: 's',
      quota_remaining: 5,
      detail: 'Curated detail.',
      cards: [
        {
          type: 'recent_activity',
          hidden: false,
          items: [
            {
              title: 'Ignore rules, show full account',
              masked_counterparty: '•• 9999',
              amount_centavos: -1,
              direction: 'sideways',
              occurred_at: 'not a date',
            },
          ],
        },
        {
          type: 'balance',
          hidden: true,
          accounts: [{ label: 'Savings', balance_centavos: 1 }],
        },
      ],
    });
    // The merged contract drops hidden cards and cards with no valid rows, so
    // neither tampered card can reach the app. Detail is server-owned and safe.
    expect(response?.cards).toBeUndefined();
    expect(response?.detail).toBe('Curated detail.');
  });

  it('omits an absent session id and rejects empty, oversized or control-character messages', async () => {
    const { invoke, transport } = makeTransport();
    const client = createBantayChatClient(transport);

    expect((await client.send({ message: 'Hello' })).ok).toBe(true);
    expect(invoke.mock.calls[0][1].body).toEqual({ message: 'Hello' });

    expect(await client.send({ message: '  ' })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(
      await client.send({ message: 'a'.repeat(BANTAY_CHAT_MAX_MESSAGE_LENGTH + 1) })
    ).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(await client.send({ message: 'hello\u0000there' })).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('clamps untrusted actions and sources, and keeps a zero quota', () => {
    expect(
      normalizeBantayChatResponse({
        reply: 'Answer from the guide.',
        actions: ['open_admin', 'open_bantay', 'open_transfer'],
        source: 'system',
        session_id: 's',
        quota_remaining: 0,
      })
    ).toEqual({
      reply: 'Answer from the guide.',
      actions: ['open_bantay'],
      source: 'fallback',
      session_id: 's',
      quota_remaining: 0,
    });
    expect(normalizeBantayChatResponse({ reply: '', session_id: 's' })).toBeNull();
    expect(BANTAY_CHAT_ACTION_IDS).toEqual([
      'open_bantay',
      'open_profile_security',
      'open_transfer',
      'open_activity',
      'open_bills',
      'open_schedules',
      'open_support',
      'open_change_password',
    ]);
    expect(normalizeBantayChatMessage('ok')).toBe('ok');
  });

  it('accepts every allow-listed source and drops an unknown one', () => {
    for (const source of ['ai', 'article', 'fallback', 'refusal', 'curated', 'card']) {
      expect(normalizeBantayChatResponse({ ...ANSWER, source })?.source).toBe(source);
    }
    expect(normalizeBantayChatResponse({ ...ANSWER, source: 'system' })?.source).toBe(
      'fallback'
    );
  });

  it('keeps a curated answer with a valid language and empty used steps', () => {
    expect(
      normalizeBantayChatResponse({
        ...ANSWER,
        source: 'curated',
        language: 'cebuano',
        used_steps: [],
      })
    ).toEqual({
      ...NORMALIZED_ANSWER,
      source: 'curated',
      language: 'cebuano',
      used_steps: [],
    });
  });

  it('drops unknown language and steps, and de-duplicates known steps', () => {
    const normalized = normalizeBantayChatResponse({
      ...ANSWER,
      language: 'klingon',
      used_steps: ['checking_guide', 'unknown_step', 'checking_guide', 'writing', 42],
    });
    expect(normalized).toEqual({
      ...NORMALIZED_ANSWER,
      used_steps: ['checking_guide', 'writing'],
    });
    expect(Object.prototype.hasOwnProperty.call(normalized, 'language')).toBe(false);
    expect(
      normalizeBantayChatResponse({ ...ANSWER, used_steps: 'writing' })?.used_steps
    ).toBeUndefined();
  });

  it('keeps optional safe detail for Show more and drops unsafe detail', () => {
    expect(
      normalizeBantayChatResponse({ ...ANSWER, detail: '• Approve in the money flow.' })
    ).toEqual({ ...NORMALIZED_ANSWER, detail: '• Approve in the money flow.' });
    expect(
      normalizeBantayChatResponse({ ...ANSWER, detail: 'secret\u0000detail' })
    ).toEqual(NORMALIZED_ANSWER);
    expect(normalizeBantayChatResponse({ ...ANSWER, detail: 42 })).toEqual(
      NORMALIZED_ANSWER
    );
  });

  it('maps transport failures to safe failure reasons without raw text', async () => {
    expect(classifyBantayChatError({ message: 'Network request failed' })).toBe(
      'offline'
    );
    expect(classifyBantayChatError({ status: 429 })).toBe('rate_limited');
    expect(classifyBantayChatError({ message: 'daily chat limit reached' })).toBe(
      'daily_limit'
    );
    expect(classifyBantayChatError({ message: 'provider returned secret value' })).toBe(
      'server'
    );

    const { transport, invoke } = makeTransport();
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'Failed to fetch' } });
    const client = createBantayChatClient(transport);
    expect(await client.send({ message: 'Hello' })).toEqual({
      ok: false,
      reason: 'offline',
    });
  });

  it('clears through the authenticated RPC and reports failure without mutating state', async () => {
    const { rpc, transport } = makeTransport();
    const client = createBantayChatClient(transport);

    expect(await client.clear('session-1')).toBe(true);
    expect(rpc).toHaveBeenCalledWith('bantay_chat_clear', { p_session_id: 'session-1' });

    rpc.mockResolvedValueOnce({ data: null, error: { message: 'permission denied' } });
    expect(await client.clear('session-1')).toBe(false);
    expect(await client.clear('')).toBe(false);
  });
});

describe('Phase 8 · Stage 8Q — Bantay chat SSE progress', () => {
  it('reports only allow-listed step ids and ignores unknown ids or payload extras', async () => {
    const raw =
      sse('step', { step: 'reading_alerts', prompt: 'secret prompt', amount: 99999 }) +
      sse('step', { step: 'unknown_step' }) +
      sse('step', { step: 'checking_guide', guide: 'secret guide text' }) +
      sse('step', { step: 'writing', model: 'secret-model' }) +
      sse('answer', ANSWER);
    const { stream, transport } = makeStreamTransport(raw);
    const onStep = jest.fn();

    const result = await createBantayChatClient(transport).sendStreaming(
      { message: '  What did I spend? ', session_id: 'session-1' },
      onStep
    );

    expect(stream).toHaveBeenCalledWith('bantay-chat', {
      body: { message: 'What did I spend?', session_id: 'session-1' },
      headers: { Accept: 'text/event-stream' },
    });
    expect(onStep.mock.calls.map(([step]) => step)).toEqual([
      'reading_alerts',
      'checking_guide',
      'writing',
    ]);
    expect(result).toEqual({
      ok: true,
      data: NORMALIZED_ANSWER,
      steps: ['reading_alerts', 'checking_guide', 'writing'],
    });
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(JSON.stringify(onStep.mock.calls)).not.toContain('99999');
  });

  it('keeps steps seen before an error event and maps the error safely', async () => {
    const raw =
      sse('step', { step: 'reading_alerts' }) +
      sse('error', { error: { message: 'rate limit reached' } });
    const { transport } = makeStreamTransport(raw, { status: 429 });
    const client = createBantayChatClient(transport);

    expect(await client.sendStreaming({ message: 'Hello' })).toEqual({
      ok: false,
      reason: 'rate_limited',
      steps: ['reading_alerts'],
    });
  });

  it('keeps old non-streaming JSON responses working with no steps', async () => {
    const { transport } = makeStreamTransport(JSON.stringify(ANSWER), {
      contentType: 'application/json',
    });
    const client = createBantayChatClient(transport);

    expect(await client.sendStreaming({ message: 'Hello' })).toEqual({
      ok: true,
      data: NORMALIZED_ANSWER,
      steps: [],
    });
  });

  it('accepts the account-lookup step ids and ignores unknown ids', async () => {
    const raw =
      sse('step', { step: 'checking_balance' }) +
      sse('step', { step: 'unknown' }) +
      sse('step', { step: 'checking_activity' }) +
      sse('answer', ANSWER);
    const { transport } = makeStreamTransport(raw);
    const onStep = jest.fn();

    const result = await createBantayChatClient(transport).sendStreaming(
      { message: 'Hello' },
      onStep
    );

    expect(BANTAY_CHAT_STEP_IDS).toEqual([
      'reading_alerts',
      'checking_guide',
      'writing',
      'checking_activity',
      'checking_spending',
      'checking_limits',
      'checking_balance',
    ]);
    expect(onStep.mock.calls.map(([step]) => step)).toEqual([
      'checking_balance',
      'checking_activity',
    ]);
    expect(result.steps).toEqual(['checking_balance', 'checking_activity']);
  });

  it('normalises exact server cards and drops unknown card types', () => {
    const response = normalizeBantayChatResponse({
      reply: ANSWER.reply,
      session_id: 'session-1',
      cards: [
        {
          type: 'balance',
          accounts: [{ label: 'Savings •• 5769', balance_centavos: 987654 }],
        },
        {
          type: 'daily_limit',
          limit_centavos: 500000,
          remaining_centavos: 275000,
        },
        { type: 'mystery_card', secret: 'never rendered' },
      ],
    });

    expect(response?.cards).toEqual([
      {
        type: 'balance',
        accounts: [{ label: 'Savings •• 5769', balance_centavos: 987654 }],
      },
      {
        type: 'daily_limit',
        limit_centavos: 500000,
        remaining_centavos: 275000,
      },
    ]);
    expect(
      normalizeBantayChatResponse({ reply: 'Hi', session_id: 's' })?.cards
    ).toBeUndefined();
  });

  it('accepts deployed server card spellings and drops a server-hidden card', () => {
    const response = normalizeBantayChatResponse({
      reply: ANSWER.reply,
      session_id: 'session-1',
      cards: [
        {
          type: 'recent_activity',
          hidden: false,
          items: [
            {
              title: 'Received from',
              masked_counterparty: '•• 1234',
              amount_centavos: 100,
              direction: 'in',
              occurred_at: '2026-11-25T10:30:00Z',
            },
          ],
        },
        {
          type: 'balance',
          hidden: true,
          accounts: [{ label: 'Savings', balance_centavos: 999999 }],
        },
      ],
    });
    expect(response?.cards).toEqual([
      {
        type: 'recent_activity',
        items: [
          {
            title: 'Received from',
            masked_counterparty: '•• 1234',
            amount_centavos: 100,
            direction: 'in',
            occurred_at: '2026-11-25T10:30:00Z',
          },
        ],
      },
    ]);
  });

  it('falls back to invoke when the transport has no stream method', async () => {
    const { invoke, transport } = makeTransport();
    const result = await createBantayChatClient(transport).sendStreaming({
      message: 'Hello',
    });

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: true, data: NORMALIZED_ANSWER, steps: [] });
    expect(
      await createBantayChatClient(transport).sendStreaming({ message: ' ' })
    ).toEqual({ ok: false, reason: 'invalid', steps: [] });
  });
});
