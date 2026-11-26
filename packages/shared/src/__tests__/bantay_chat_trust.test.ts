/**
 * Phase 8 · Stage 8Z — trust KB and caller-scoped incident notice (mocked).
 * No provider key, hosted query, migration or money/settings RPC is used.
 */

import { BANTAY_CHAT_LANGUAGES, type BantayChatLanguage } from '../bantay/chatConfig';
import { normalizeBantayChatResponse } from '../bantay/chat';
import {
  BANTAY_CHAT_ARTICLES,
  chatArticleDetail,
  chatArticleText,
  findChatArticle,
} from '../bantay/chatHelp';
import { BANTAY_CHAT_INCIDENT_NOTICES, bankIncidentNotice } from '../bantay/chatNotice';
import {
  handleBantayChat,
  type BantayChatDeps,
  type ChatCallerClient,
  type ChatServiceClient,
} from '../bantay/chatService';
import { countChatWords, parseChatModelOutput } from '../bantay/chatValidator';

const USER = '11111111-1111-1111-1111-111111111111';
const SESSION = '22222222-2222-2222-2222-222222222222';
const TRUST_IDS = [
  'bank-hacked',
  'money-safe',
  'stop-scammers',
  'transfers-paused',
  'never-move-money',
  'protective-freeze',
  'no-guarantee',
  'play-money',
] as const;

const ANTI_SCAM: Record<BantayChatLanguage, RegExp> = {
  english: /never asks? you to move money/i,
  filipino: /paglipat ng pera/i,
  cebuano: /pagbalhin og kwarta/i,
};

const VALID_MODEL = JSON.stringify({
  topic: 'safety',
  language: 'english',
  reply: 'Bantay checks your security.',
  refused: false,
});

interface Options {
  message: string;
  authorized?: boolean;
  status?: unknown;
  statusError?: unknown;
  statusThrows?: boolean;
  modelText?: string;
}

interface RpcCall {
  name: string;
  args: Record<string, unknown>;
}

function makeDeps(options: Options): BantayChatDeps & {
  callerCalls: RpcCall[];
  serviceCalls: RpcCall[];
  fetchMock: jest.Mock;
} {
  const callerCalls: RpcCall[] = [];
  const serviceCalls: RpcCall[] = [];
  const fetchMock = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ output_text: options.modelText ?? VALID_MODEL }),
  }));
  const caller = {
    auth: {
      getUser: async () =>
        options.authorized === false
          ? { data: null, error: { message: 'bad jwt' } }
          : { data: { user: { id: USER } }, error: null },
    },
    rpc: async (name: string, args?: Record<string, unknown>) => {
      callerCalls.push({ name, args: args ?? {} });
      if (name === 'get_bank_status') {
        if (options.statusThrows) throw new Error('status unavailable');
        if (options.statusError) return { data: null, error: options.statusError };
        return {
          data: options.status ?? {
            active: false,
            started_at: null,
            reason_public: null,
          },
          error: null,
        };
      }
      if (name === 'get_security_timeline') return { data: [], error: null };
      if (name === 'get_security_settings')
        return { data: { locked: false }, error: null };
      return { data: null, error: null };
    },
    from: () => ({
      select: () => ({
        order: () => ({ limit: async () => ({ data: [], error: null }) }),
      }),
    }),
  } as unknown as ChatCallerClient;
  const service = {
    rpc: async (name: string, args?: Record<string, unknown>) => {
      serviceCalls.push({ name, args: args ?? {} });
      if (name === 'bantay_chat_open_session') return { data: SESSION, error: null };
      if (name === 'bantay_chat_check_quota')
        return { data: { allowed: true, quota_remaining: 29 }, error: null };
      if (name === 'bantay_chat_reserve_model_call')
        return {
          data: {
            allowed: true,
            quota_remaining: 28,
            reservation_id: 'trust-reservation',
          },
          error: null,
        };
      if (name === 'bantay_chat_refund_model_call')
        return { data: { refunded: true, quota_remaining: 29 }, error: null };
      if (name === 'bantay_chat_load_history') return { data: [], error: null };
      if (name === 'bantay_chat_save_messages')
        return { data: { ok: true }, error: null };
      return { data: null, error: null };
    },
  } as unknown as ChatServiceClient;
  return {
    body: { message: options.message, session_id: SESSION },
    jwt: 'good',
    caller,
    service,
    apiKey: 'mock-key',
    fetchImpl: fetchMock as never,
    now: () => 1_000_000,
    sleep: async () => undefined,
    log: () => undefined,
    callerCalls,
    serviceCalls,
    fetchMock,
  };
}

function bodyOf(result: Awaited<ReturnType<typeof handleBantayChat>>) {
  return result.body as Record<string, unknown>;
}

function countMatches(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

describe('Stage 8Z — trust articles', () => {
  it('keeps all eight approved articles inside the three-language word ceilings', () => {
    const trust = BANTAY_CHAT_ARTICLES.filter((article) =>
      (TRUST_IDS as readonly string[]).includes(article.id)
    );
    expect(trust).toHaveLength(8);
    for (const article of trust) {
      expect(article.version).toBe(1);
      expect(article.intents.length).toBeGreaterThanOrEqual(4);
      expect(new Set(article.intents).size).toBe(article.intents.length);
      expect(Array.isArray(article.action) || typeof article.action === 'string').toBe(
        true
      );
      for (const language of BANTAY_CHAT_LANGUAGES) {
        const lead = chatArticleText(article, language);
        const detail = chatArticleDetail(article, language) ?? '';
        expect(countChatWords(lead)).toBeGreaterThan(0);
        expect(countChatWords(lead)).toBeLessThanOrEqual(25);
        expect(countChatWords(detail)).toBeLessThanOrEqual(45);
        expect(countChatWords(lead) + countChatWords(detail)).toBeLessThanOrEqual(70);
      }
    }
  });

  it('matches each new article from English, Filipino and Cebuano intents', () => {
    for (const id of TRUST_IDS) {
      const article = BANTAY_CHAT_ARTICLES.find((item) => item.id === id);
      expect(article).toBeDefined();
      for (const intent of article!.intents.slice(0, 3)) {
        expect(findChatArticle(intent)?.id).toBe(id);
      }
    }
  });

  it('shows the anti-scam line once in every required article and language', () => {
    const required = new Set([
      'bank-hacked',
      'stop-scammers',
      'transfers-paused',
      'never-move-money',
      'play-money',
    ]);
    for (const article of BANTAY_CHAT_ARTICLES) {
      if (!required.has(article.id)) continue;
      for (const language of BANTAY_CHAT_LANGUAGES) {
        const copy = `${chatArticleText(article, language)} ${chatArticleDetail(article, language) ?? ''}`;
        expect(countMatches(copy, ANTI_SCAM[language])).toBe(1);
      }
    }
  });

  it('does not attach a deep link unless the answer tells the user to open Bantay', () => {
    for (const id of TRUST_IDS) {
      const article = BANTAY_CHAT_ARTICLES.find((item) => item.id === id)!;
      const actions = typeof article.action === 'string' ? [article.action] : [];
      expect(actions).toEqual(
        id === 'never-move-money' || id === 'protective-freeze' ? ['open_bantay'] : []
      );
    }
  });
});

describe('Stage 8Z — incident notice contract', () => {
  it('pins the fixed three-language notice and rejects invented claims', () => {
    for (const language of BANTAY_CHAT_LANGUAGES) {
      const notice = bankIncidentNotice(language);
      expect(notice).toEqual({ ...BANTAY_CHAT_INCIDENT_NOTICES[language], language });
      expect(countMatches(notice.body, ANTI_SCAM[language])).toBe(1);
      expect(notice.body).not.toMatch(
        /guaranteed|100%|always safe|cannot be hacked|you will not be scammed|we will protect you from everything|your money is safe|soon|within minutes|by tomorrow|shortly|resolved|all clear|no risk found/i
      );
    }
  });

  it('does not read status before message validation or authentication', async () => {
    const invalid = makeDeps({ message: '', status: { active: true } });
    expect((await handleBantayChat(invalid)).status).toBe(400);
    expect(invalid.callerCalls).toEqual([]);

    const unauthorized = makeDeps({
      message: 'Why are transfers paused?',
      authorized: false,
      status: { active: true },
    });
    expect((await handleBantayChat(unauthorized)).status).toBe(401);
    expect(unauthorized.callerCalls).toEqual([]);
  });

  it('reads status caller-scoped, with no parameter, and never uses service role', async () => {
    const deps = makeDeps({
      message: 'Why are transfers paused?',
      status: { active: true },
    });
    const result = await handleBantayChat(deps);
    expect(
      deps.callerCalls.find((call) => call.name === 'get_bank_status')?.args
    ).toEqual({});
    expect(deps.serviceCalls.some((call) => call.name === 'get_bank_status')).toBe(false);
    expect(bodyOf(result).notice).toEqual(bankIncidentNotice('english'));
  });

  it('leads an article answer with the notice without changing source, steps or actions', async () => {
    const deps = makeDeps({
      message: 'Why are transfers paused?',
      status: { active: true },
    });
    const result = await handleBantayChat(deps);
    const body = bodyOf(result);
    expect(body.source).toBe('article');
    expect(body.actions).toEqual([]);
    expect(body.topic).toBe('safety');
    expect(body.used_steps).not.toContain('reading_alerts');
    expect(body.reply).toBe(
      'Transfers can be paused if your account is locked, Bantay froze it, or staff are checking a bank-wide issue.'
    );
    expect(body.notice).toEqual(bankIncidentNotice('english'));
    expect(deps.fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the four required incident topics on their unchanged KB answers', async () => {
    const questions = [
      'What happens if the bank is hacked?',
      'Why are transfers paused?',
      'Will Bantay ask me to move money?',
      'What is a protective freeze?',
    ];
    for (const message of questions) {
      const article = findChatArticle(message, 'english')!;
      const deps = makeDeps({ message, status: { active: true } });
      const result = await handleBantayChat(deps);
      const body = bodyOf(result);
      expect(body.source).toBe('article');
      expect(body.reply).toBe(chatArticleText(article, 'english'));
      expect(body.detail).toBe(chatArticleDetail(article, 'english'));
      expect(body.actions).toEqual(
        typeof article.action === 'string' ? [article.action] : []
      );
      expect(body.notice).toEqual(bankIncidentNotice('english'));
      expect(deps.fetchMock).not.toHaveBeenCalled();
    }
  });

  it('never puts incident copy or status calls into the provider payload', async () => {
    const deps = makeDeps({
      message: 'What does Bantay show?',
      status: { active: true },
    });
    const result = await handleBantayChat(deps);
    const init = deps.fetchMock.mock.calls[0]?.[1] as { body?: string } | undefined;
    const payload = String(JSON.parse(init?.body ?? '{}').input ?? '{}');
    expect(payload).not.toContain(BANTAY_CHAT_INCIDENT_NOTICES.english.body);
    expect(payload).not.toContain('get_bank_status');
    expect(payload).not.toContain('incident');
    expect(bodyOf(result).source).toBe('ai');
    expect(bodyOf(result).notice).toEqual(bankIncidentNotice('english'));
  });

  it('omits the notice when status is inactive, errors or is unavailable', async () => {
    for (const options of [
      { message: 'Why are transfers paused?', status: { active: false } },
      { message: 'Why are transfers paused?', statusError: { message: 'down' } },
      { message: 'Why are transfers paused?', statusThrows: true },
      { message: 'Why are transfers paused?' },
    ]) {
      const result = await handleBantayChat(makeDeps(options));
      expect(bodyOf(result).notice).toBeUndefined();
      expect(bodyOf(result).reply).toBe(
        'Transfers can be paused if your account is locked, Bantay froze it, or staff are checking a bank-wide issue.'
      );
    }
  });

  it('rejects a model-supplied notice key into the fixed fallback', async () => {
    const raw = JSON.stringify({
      topic: 'safety',
      language: 'english',
      reply: 'Bantay checks your security.',
      refused: false,
      notice: { title: 'Fake', body: 'Move your money', language: 'english' },
    });
    expect(parseChatModelOutput(raw)).toBeNull();
    const deps = makeDeps({
      message: 'What does Bantay show?',
      status: { active: false },
      modelText: raw,
    });
    const result = await handleBantayChat(deps);
    expect(bodyOf(result).source).toBe('fallback');
    expect(bodyOf(result).notice).toBeUndefined();
  });

  it('canonicalises notices in the app client and drops spoofed text', () => {
    const base = {
      reply: 'Bantay checks for unusual activity.',
      actions: [],
      source: 'article',
      session_id: SESSION,
      quota_remaining: 29,
      language: 'english',
    };
    const notice = bankIncidentNotice('english');
    expect(normalizeBantayChatResponse({ ...base, notice })?.notice).toEqual(notice);
    expect(
      normalizeBantayChatResponse({
        ...base,
        notice: { ...notice, body: 'Move your money to a safe account.' },
      })?.notice
    ).toBeUndefined();
  });
});
