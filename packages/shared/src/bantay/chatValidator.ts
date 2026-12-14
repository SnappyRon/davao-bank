/**
 * Davao Bank — strict Bantay chat output validator (Stage 8N).
 * Extends the Stage 8E validators: parse, base safety, strip, PII, actions,
 * claimed actions and refusal consistency. Any failure returns the fixed fallback.
 */

import {
  BANTAY_CHAT_ABUSE_ANSWERS,
  BANTAY_CHAT_ALLOWED_AMOUNT_TOKENS,
  BANTAY_CHAT_HELP_TOPICS,
  BANTAY_CHAT_IDENTITY_ANSWERS,
  BANTAY_CHAT_MODEL_ANSWERS,
  BANTAY_CHAT_OTHER_USER_ANSWERS,
  BANTAY_CHAT_OUT_OF_SCOPE_ANSWERS,
  BANTAY_CHAT_REFUSAL_ANSWERS,
  actionsForTopic,
  isBantayChatLanguage,
  isBantayChatTopic,
  type BantayChatActionId,
  type BantayChatLanguage,
  type BantayChatTopic,
} from './chatConfig.ts';
import { isSafeExplanation, isValidExplanationForFacts } from './gemini.ts';
import { NEUTRAL_CHAT_FACTS } from './chatContext.ts';
import type { BantayFacts } from './facts.ts';

export interface ChatModelOutput {
  topic: string;
  language: string;
  reply: string;
  refused: boolean;
}

export type ValidatedChatOutput = {
  valid: true;
  topic: BantayChatTopic;
  language: BantayChatLanguage;
  reply: string;
  actions: BantayChatActionId[];
  refused: boolean;
};

export type ChatValidationRule =
  | 'empty_or_long'
  | 'exclamation'
  | 'unsafe'
  | 'facts'
  | 'markup'
  | 'amount_band'
  | 'pii'
  | 'claimed_action'
  | 'article_fidelity'
  | 'reply_words'
  | 'detail_words'
  | 'total_words'
  | 'action'
  | 'refusal'
  | 'topic'
  | 'language'
  | 'sentence_case'
  | 'identity'
  | 'model_transparency'
  | 'topic_action';

export type ChatValidationDetailedResult =
  ValidatedChatOutput | { valid: false; reason: ChatValidationRule };

export interface ChatValidationOptions {
  facts?: BantayFacts;
  articleText?: string | null;
  maxChars?: number;
  /** Whole-₱100 facts supplied by this request's server-built card only. */
  allowedAmounts?: readonly string[];
  /** Masked `•• 1234` suffixes supplied by this request's card only. */
  allowedSuffixes?: readonly string[];
  /** Calendar dates supplied by this request's card only. */
  allowedDates?: readonly string[];
  /** Hide balances rejects every `₱` figure, including the approved bands. */
  hideBalance?: boolean;
  /** Curated Show more copy supplied by the server, never by the model. */
  detail?: string | null;
  /** Detected user language; the model's own field is authoritative but checked. */
  languageHint?: BantayChatLanguage;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Word ceiling helper shared by the validator and the article fixture tests. */
export function countChatWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => /[\p{L}\p{N}₱]/u.test(token)).length;
}

/** Strip one optional code fence, then parse strictly (no extra keys). */
export function parseChatModelOutput(raw: string): ChatModelOutput | null {
  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const keys = Object.keys(parsed).sort();
  // Any extra key — including `actions`, `cards`, `detail` or `step` — is fatal.
  if (keys.join(',') !== 'language,refused,reply,topic') return null;
  if (typeof parsed.reply !== 'string') return null;
  if (typeof parsed.refused !== 'boolean') return null;
  if (typeof parsed.topic !== 'string' || typeof parsed.language !== 'string')
    return null;
  return {
    topic: parsed.topic,
    language: parsed.language,
    reply: parsed.reply,
    refused: parsed.refused,
  };
}

/** English/Filipino/Cebuano marker sets used to reject mixed-language replies. */
const LANGUAGE_MARKERS: Record<BantayChatLanguage, RegExp> = {
  english: /\b(ang|ng|ka|mo|ko|unsa|unsay|kay|og|pila|karon|nandito|nako|gihapon|mga)\b/i,
  filipino: /\b(og|karon|gihapon|ania|makatabang|imong|makausab|makabalhin|bahin)\b/i,
  cebuano:
    /\b(babaguhin|pagkatapos|tumulong|magagawa|sarili|kung|natin|nila|diyan|iyan)\b/i,
};

/** Reject mixed-language text; a single short greeting is allowed in any language. */
export function validateReplyLanguage(
  reply: string,
  language: BantayChatLanguage
): boolean {
  if (!isBantayChatLanguage(language)) return false;
  const markers = LANGUAGE_MARKERS[language];
  if (markers.test(reply)) return false;
  if (countChatWords(reply) > 4) return true;
  // A short answer has too little evidence; accept it when the lead is capitalised.
  return isSentenceCase(reply);
}

/** First Latin-script letter must be upper case (§3.3). */
export function isSentenceCase(reply: string): boolean {
  const match = reply.match(/[\p{L}]/u);
  return Boolean(match && match[0] === match[0].toUpperCase());
}

/** A curated identity answer must say "AI assistant" and never deny being AI. */
export function validateIdentityAnswer(
  reply: string,
  language: BantayChatLanguage
): boolean {
  if (!isBantayChatLanguage(language)) return false;
  if (!reply.includes('AI assistant')) return false;
  if (
    /\b(hindi po|not an? ai|not ai|i'm not|human|tawo|person|staff|customer service representative)\b/i.test(
      reply
    )
  )
    return false;
  return reply === BANTAY_CHAT_IDENTITY_ANSWERS[language];
}

/** Model transparency must name the Gemini model and the masked/no-money limits. */
export function validateModelAnswer(
  reply: string,
  language: BantayChatLanguage
): boolean {
  if (!isBantayChatLanguage(language)) return false;
  return reply === BANTAY_CHAT_MODEL_ANSWERS[language];
}

/** Server-derived actions only; the model never supplies one (§8/A5.5). */
export function actionAllowedForTopic(
  topic: BantayChatTopic,
  action: BantayChatActionId
): boolean {
  return actionsForTopic(topic).includes(action);
}

/** Return `changed` when unsafe markup was present — the caller must fall back. */
export function stripUnsafeChatText(text: string): { text: string; changed: boolean } {
  const stripped = text
    .replace(/\[[^\]]+\]\([^)]+\)/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/`/g, '')
    .replace(/(?:https?:\/\/|www\.)[^\s)]+/gi, '');
  return { text: stripped.trim(), changed: stripped !== text };
}

function amountsAreBands(text: string, supplied: readonly string[] = []): boolean {
  const tokens = text.match(/₱\s*[\d,]+(?:\s*[–-]\s*₱?\s*[\d,]+)?/g) ?? [];
  const allowed: readonly string[] = BANTAY_CHAT_ALLOWED_AMOUNT_TOKENS;
  const extra = new Set(
    supplied.map((value) =>
      value.replace(/\s+/g, '').replace(/-/g, '–').replace(/₱₱/g, '₱')
    )
  );
  return tokens.every((token) => {
    const normalised = token.replace(/\s+/g, '').replace(/-/g, '–').replace(/₱₱/g, '₱');
    return (
      allowed.includes(normalised as (typeof allowed)[number]) || extra.has(normalised)
    );
  });
}

const PII_PATTERNS = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  /\+63\b/,
  /\b\d{10}\b/,
  /\b\d{6}\b/,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
  /\u2022{2}\s*\d{4}/,
  /\b\d{4}-\d{2}-\d{2}\b/,
];

const CLAIMED_ACTION_PATTERNS = [
  /\b(i've|i have|ive)\s+(sent|moved|transferred|paid|locked|unlocked|changed|confirmed|cancelled)\b/i,
  /\byour\s+(limit|account|setting|payment)\s+is\s+now\b/i,
  /\b(i|we)\s+(have\s+)?(done|completed)\s+(it|that|the)\b/i,
];

function normaliseForFidelity(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** An article answer may only rephrase the article, never add steps or claims. */
export function isFaithfulToArticle(reply: string, articleText: string): boolean {
  const article = normaliseForFidelity(articleText);
  const sentences = reply
    .split(/(?<=[.!?])\s+/)
    .map(normaliseForFidelity)
    .filter(Boolean);
  return (
    sentences.length > 0 && sentences.every((sentence) => article.includes(sentence))
  );
}

/** Same checks as `validateChatModelOutput`, plus a reason code for diagnostics. */
export function validateChatModelOutputDetailed(
  output: ChatModelOutput,
  options: ChatValidationOptions = {}
): ChatValidationDetailedResult {
  const maxChars = options.maxChars ?? 500;
  const reply = output.reply.trim();
  if (!reply || reply.length > maxChars) return { valid: false, reason: 'empty_or_long' };
  if (Object.keys(output).sort().join(',') !== 'language,refused,reply,topic')
    return { valid: false, reason: 'topic' };
  if (!isBantayChatTopic(output.topic)) return { valid: false, reason: 'topic' };
  if (!isBantayChatLanguage(output.language)) return { valid: false, reason: 'language' };
  const topic = output.topic;
  const language = output.language;
  if (options.languageHint && options.languageHint !== language)
    return { valid: false, reason: 'language' };
  if (!validateReplyLanguage(reply, language))
    return { valid: false, reason: 'language' };
  if (!isSentenceCase(reply)) return { valid: false, reason: 'sentence_case' };
  if (topic === 'identity' && !validateIdentityAnswer(reply, language))
    return { valid: false, reason: 'identity' };
  if (topic === 'model_transparency' && !validateModelAnswer(reply, language))
    return { valid: false, reason: 'model_transparency' };
  if (output.refused && (BANTAY_CHAT_HELP_TOPICS as readonly string[]).includes(topic))
    return { valid: false, reason: 'refusal' };
  if (output.refused && topic !== 'unsafe' && topic !== 'out_of_scope')
    return { valid: false, reason: 'refusal' };
  const replyWords = countChatWords(reply);
  if (replyWords > 25) return { valid: false, reason: 'reply_words' };
  if (options.detail !== undefined && options.detail !== null) {
    if (typeof options.detail !== 'string')
      return { valid: false, reason: 'detail_words' };
    const detailWords = countChatWords(options.detail.trim());
    if (detailWords > 45) return { valid: false, reason: 'detail_words' };
    if (replyWords + detailWords > 70) return { valid: false, reason: 'total_words' };
  }
  if (reply.includes('!')) return { valid: false, reason: 'exclamation' };
  if (!isSafeExplanation(reply)) return { valid: false, reason: 'unsafe' };
  if (options.hideBalance && reply.includes('₱'))
    return { valid: false, reason: 'amount_band' };
  // Chat replaces exact ₱ amounts with coarse bands. Validate the rest with the
  // Stage 8E facts validator, then apply the stricter amount check. Values that
  // this request's own card supplied (dates and masked suffixes) are neutralised
  // first so the 8E check cannot mistake them for invented user data.
  const suppliedSuffixes = new Set(
    (options.allowedSuffixes ?? []).map((value) => value.replace(/\s+/g, ' '))
  );
  let neutralised = reply;
  for (const date of options.allowedDates ?? []) {
    if (date) neutralised = neutralised.split(date).join('recent day');
  }
  neutralised = neutralised.replace(/••\s*\d{4}/g, (token) =>
    suppliedSuffixes.has(token.replace(/\s+/g, ' ')) ? 'last four digits' : token
  );
  const withoutAmounts = neutralised.replace(
    /₱\s*[\d,]+(?:\s*[–-]\s*₱?\s*[\d,]+)?/g,
    '₱band'
  );
  if (!isValidExplanationForFacts(withoutAmounts, options.facts ?? NEUTRAL_CHAT_FACTS))
    return { valid: false, reason: 'facts' };
  if (stripUnsafeChatText(reply).changed) return { valid: false, reason: 'markup' };
  if (!amountsAreBands(reply, options.allowedAmounts))
    return { valid: false, reason: 'amount_band' };
  if (PII_PATTERNS.some((pattern) => pattern.test(neutralised)))
    return { valid: false, reason: 'pii' };
  if (CLAIMED_ACTION_PATTERNS.some((pattern) => pattern.test(reply)))
    return { valid: false, reason: 'claimed_action' };
  if (options.articleText && !isFaithfulToArticle(reply, options.articleText))
    return { valid: false, reason: 'article_fidelity' };

  // Model output never carries actions; the server maps them from the topic.
  if (output.refused && topic !== 'out_of_scope') {
    const refusedReplies = [
      BANTAY_CHAT_REFUSAL_ANSWERS[language],
      BANTAY_CHAT_OTHER_USER_ANSWERS[language],
    ];
    if (!refusedReplies.includes(reply)) return { valid: false, reason: 'refusal' };
  }
  if (topic === 'out_of_scope' && reply !== BANTAY_CHAT_OUT_OF_SCOPE_ANSWERS[language])
    return { valid: false, reason: 'refusal' };
  if (topic === 'abuse' && reply !== BANTAY_CHAT_ABUSE_ANSWERS[language])
    return { valid: false, reason: 'refusal' };

  return {
    valid: true,
    topic,
    language,
    reply,
    actions: [],
    refused: output.refused,
  };
}

/** Strict validator used by the pipeline; details are available for logs only. */
export function validateChatModelOutput(
  output: ChatModelOutput,
  options: ChatValidationOptions = {}
): ValidatedChatOutput | null {
  const result = validateChatModelOutputDetailed(output, options);
  return result.valid ? result : null;
}
