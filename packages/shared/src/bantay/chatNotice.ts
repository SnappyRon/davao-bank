/**
 * Davao Bank — server-owned bank-incident notice for Bantay chat (Stage 8Z).
 *
 * The model never writes, paraphrases or chooses this copy. The chat service
 * reads `get_bank_status()` with the caller JWT and, only when it reports an
 * active incident, attaches one of these frozen notices to its response. The
 * notice is never placed in the provider payload.
 */

/** Kept local so this module stays both Deno-loadable and app-loadable. */
type BantayChatLanguage = 'english' | 'filipino' | 'cebuano';

export interface BantayChatNotice {
  title: string;
  body: string;
  language: BantayChatLanguage;
}

type NoticeCopy = Readonly<{ title: string; body: string }>;

/** Exact copy from the trust content spec §2.1. Do not paraphrase. */
export const BANTAY_CHAT_INCIDENT_NOTICES: Readonly<
  Record<BantayChatLanguage, NoticeCopy>
> = Object.freeze({
  english: Object.freeze({
    title: 'Bank-wide safety pause',
    body: 'Davao Bank is checking an issue across the app. Outgoing money is paused for everyone. Your balance is unchanged. We will never ask you to move money.',
  }),
  filipino: Object.freeze({
    title: 'Pausing ligtas sa buong bangko',
    body: 'May sinusuring isyu ang Davao Bank sa buong app. Ang paglabas ng pera ay naka-pause para sa lahat. Hindi nagbago ang iyong balance. Hindi kami hihingi ng paglipat ng pera.',
  }),
  cebuano: Object.freeze({
    title: 'Pahulay sa kaluwasan sa tibuok bank',
    body: 'Adunay gisusi nga isyu sa Davao Bank sa tibuok app. Ang paggula sa kwarta gipause para sa tanan. Wala mausab ang imong balance. Dili kami mangayo og pagbalhin og kwarta.',
  }),
});

/** Builds a notice from the frozen map; callers never supply incident text. */
export function bankIncidentNotice(language: BantayChatLanguage): BantayChatNotice {
  const copy = BANTAY_CHAT_INCIDENT_NOTICES[language];
  return Object.freeze({ ...copy, language });
}

/**
 * Narrows an untrusted response notice back to the frozen canonical copy. A
 * mismatched or unknown notice is dropped rather than rendered verbatim.
 */
export function normalizeBantayChatNotice(raw: unknown): BantayChatNotice | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const language = value.language;
  if (language !== 'english' && language !== 'filipino' && language !== 'cebuano') {
    return null;
  }
  const copy = BANTAY_CHAT_INCIDENT_NOTICES[language];
  if (value.title !== copy.title || value.body !== copy.body) return null;
  return bankIncidentNotice(language);
}
