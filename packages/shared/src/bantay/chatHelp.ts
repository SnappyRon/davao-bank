/**
 * Davao Bank — compiled, curated Bantay chat help (Stage 8N).
 *
 * Source of truth: docs/specs/bantay-help/*.md. Only `status: approved` articles
 * are compiled here; at build time this file is imported directly by the Edge
 * Function (no runtime file reads, embeddings, training or web grounding).
 */

import {
  BANTAY_CHAT_CACHE_MAX,
  BANTAY_CHAT_CACHE_TTL_MS,
  type BantayChatActionId,
} from './chatConfig.ts';
import type { BantayChatLookup } from './chatLookups.ts';
import type { ChatLanguage } from './chatRedact.ts';

export interface ChatHelpArticle {
  id: string;
  version: number;
  title: string;
  intents: readonly string[];
  action: BantayChatActionId;
  text: string;
  /** Server-built leads in each supported reply language (quality fixes §2.5). */
  filipino?: string;
  cebuano?: string;
  taglish?: string;
  /** Set when this guide is paired with a server-built lookup card. */
  card?: BantayChatLookup;
  textWithoutCard?: string;
  filipinoWithoutCard?: string;
  cebuanoWithoutCard?: string;
  detail?: string;
  detailFilipino?: string;
  detailCebuano?: string;
  detailTaglish?: string;
  taglishWithoutCard?: string;
}

export const BANTAY_CHAT_ARTICLES: readonly ChatHelpArticle[] = [
  {
    id: 'password-change',
    version: 1,
    title: 'Change your password',
    intents: [
      'change password',
      'change my password',
      'how do i change my password',
      'how to change my password',
      'unsaon pag change sa password',
      'unsaon pag-usab sa password',
      'paano ko babaguhin ang password',
    ],
    action: 'open_change_password',
    text: 'Open Profile, then Security, and choose Change password.',
    filipino:
      'Buksan ang Profile, pagkatapos ang Security, at piliin ang Change password.',
    cebuano: 'Ablihi ang Profile, dayon Security, ug pilia ang Change password.',
    detail:
      'Chat can show you where to change it, but it cannot change your password. Use your current password and an authenticator code.',
    detailFilipino:
      'Pwede ipakita ng chat kung saan ito babaguhin, pero hindi nito mababago ang password mo. Gamitin ang kasalukuyan mong password at authenticator code.',
    detailCebuano:
      'Makita sa chat kung asa kini usbon, apan dili ni mausab ang imong password. Gamita ang imong kasamtangang password ug authenticator code.',
  },
  {
    id: 'freeze-card',
    version: 1,
    title: 'Freeze your card',
    intents: [
      'freeze my card',
      'how do i freeze my card',
      'how to freeze my card',
      'unsaon pag-freeze sa card',
      'paano i-freeze ang card',
    ],
    action: 'open_bantay',
    text: 'Open Bantay, tap Freeze card, and confirm. New card payments stop right away.',
    filipino:
      'Buksan ang Bantay, i-tap ang Freeze card, at kumpirmahin. Agad na humihinto ang bagong card payments.',
    cebuano:
      'Ablihi ang Bantay, i-tap ang Freeze card, ug kumpirma. Mohunong dayon ang bag-ong card payments.',
    detail:
      'Existing scheduled card payments pause until you unfreeze the card. No money is moved or deleted.',
    detailFilipino:
      'Humihinto ang mga nakaiskedyul na card payments hangga hindi mo muling binubuksan ang card. Walang pera ang gumalaw o nawala.',
    detailCebuano:
      'Ma-pause ang mga naka-iskedyul nga card payments hangtod ma-unfreeze nimo ang card. Wala kwarta nga molihok o mawala.',
  },
  {
    id: 'update-details',
    version: 1,
    title: 'Update your details',
    intents: [
      'update my details',
      'how do i update my details',
      'change my email address',
      'unsaon pag-usab sa details',
      'paano ko ia-update ang details',
    ],
    action: 'open_profile_security',
    text: 'Open Profile, then Security, and choose Update details.',
    filipino:
      'Buksan ang Profile, pagkatapos ang Security, at piliin ang Update details.',
    cebuano: 'Ablihi ang Profile, dayon Security, ug pilia ang Update details.',
    detail:
      'Chat can show you where to update them, but it cannot change your details. Confirm with your password and authenticator code.',
    detailFilipino:
      'Pwede ipakita ng chat kung saan ito ia-update, pero hindi nito mababago ang details mo. Kumpirmahin gamit ang password at authenticator code.',
    detailCebuano:
      'Makita sa chat kung asa kini i-update, apan dili ni mausab ang imong details. Kumpirma gamit ang password ug authenticator code.',
  },
  {
    id: 'lock-account',
    version: 2,
    title: 'Lock your account',
    intents: [
      'lock account',
      'lock my account',
      'how do i lock my account',
      'freeze my account',
      'stop payments',
      'i think someone has my account',
      'unsaon pag lock sa account',
      'unsaon pag-lock ang account',
      'paano i-lock ang account',
    ],
    action: 'open_bantay',
    text: 'Open Bantay, tap Lock my account, and confirm. Outgoing payments stop right away.',
    filipino:
      'Buksan ang Bantay, i-tap ang Lock my account, at kumpirmahin. Agad na humihinto ang outgoing payments.',
    cebuano:
      'Ablihi ang Bantay, i-tap ang Lock my account, ug kumpirma. Mohunong dayon ang outgoing payments.',
    detail:
      'Scheduled payments pause. You can still sign in to see what happened. No money is moved or deleted.',
    detailFilipino:
      'Humihinto ang scheduled payments. Makakapag-sign in ka pa rin para makita ang nangyari. Walang pera ang gumalaw o nawala.',
    detailCebuano:
      'Ma-pause ang scheduled payments. Makasign in ka gihapon aron makita kung unsay nahitabo. Wala kwarta nga molihok o mawala.',
    taglish:
      'Ablihi ang Bantay, i-tap ang Lock my account, ug confirm. Mohunong dayon ang outgoing payments.',
    detailTaglish:
      'Ma-pause ang scheduled payments. Makasign in ka gihapon aron makita kung unsay nahitabo. Wala kwarta nga molihok o mawala.',
  },
  {
    id: 'unlock-account',
    version: 2,
    title: 'Unlock your account',
    intents: ['unlock', 'unblock', 'how long until i can send money again'],
    action: 'open_bantay',
    text: 'Request an unlock in Bantay and confirm it after one hour.',
    detail:
      'Use your password and authenticator code both times. Paused schedules stay paused until you resume each one.',
    taglish: 'Mangayo og unlock sa Bantay, dayon confirm human sa usa ka oras.',
    detailTaglish:
      'Gamita ang password ug authenticator code sa duha ka beses. Ang paused schedules magpabilin hangtod i-resume nimo matag usa.',
  },
  {
    id: 'daily-limit',
    version: 2,
    title: 'Your daily transfer limit',
    intents: [
      'daily limit',
      'transfer limit',
      'change limit',
      'how much can i send',
      'whats my daily limit',
      'pila ang limit karon',
      'limit ko karon',
      'ilang oras bago mag-epekto ang pagtaas',
      'pila ang akong limit karon',
    ],
    action: 'open_profile_security',
    card: 'daily_limit',
    text: "Here's your limit today. You can change it in Security settings.",
    filipino: 'Narito ang limit mo ngayon. Mababago mo ito sa Security settings.',
    cebuano: 'Ania ang imong limit karon. Mabag-o nimo kini sa Security settings.',
    textWithoutCard:
      'You can see your limit and how much is left today in Bantay. Chat can explain limits, but cannot show your exact limit here.',
    filipinoWithoutCard: 'Ang pagtaas ng limit ay nalalapat pagkatapos ng 12 oras.',
    cebuanoWithoutCard: 'Ang pagpataas molihok human sa 12 ka oras.',
    detail:
      'Lowering a limit takes effect right away. Raising it takes effect after 12 hours. Chat cannot change your limit.',
    detailFilipino:
      'Agad na nalalapat ang pagbaba ng limit. Ang pagtaas ay nalalapat pagkatapos ng 12 oras. Hindi binabago ng chat ang limit mo.',
    detailCebuano:
      'Ang pagpaubos molihok dayon. Ang pagpataas molihok human sa 12 ka oras. Dili mausab sa chat ang imong limit.',
    taglish: 'Ania ang imong limit karon. Mabag-o nimo kini sa Security settings.',
    taglishWithoutCard:
      'Makita nimo ang imong limit ug kung pila pa ang nahabilin karon sa Bantay. Dili kini makatagna sa eksaktong limit dinhi.',
    detailTaglish:
      'Ang pagpaubos molihok dayon. Ang pagpataas molihok human sa 12 ka oras. Dili mausab sa chat ang imong limit.',
  },
  {
    id: 'risk-challenge',
    version: 2,
    title: 'Why a payment needs confirmation',
    intents: [
      'why was my payment challenged',
      'why was my payment checked',
      'confirmation required',
      'payment check',
      'ngano gi-check ang payment',
      'unsa ang alert',
      'any alerts',
    ],
    action: 'open_activity',
    text: 'Bantay asks you to confirm a payment when something looks different.',
    detail:
      'A new payee, a larger amount, several quick payments, a new device or a late hour can trigger this. No money is sent until you confirm with your password and authenticator code. If you do not recognise it, lock your account in Bantay.',
    taglish: 'Nangayo og confirmation ang Bantay kung daw dili kasagaran ang payment.',
    detailTaglish:
      'Bag-ong payee, mas dako nga amount, daghang payments, bag-ong device o hapon na ang mahimong hinungdan. Wala kwarta nga ipadala hangtod dili ka mo-confirm gamit ang password ug authenticator code. Kung dili nimo kila ang payment, i-lock ang account sa Bantay.',
  },
  {
    id: 'new-device',
    version: 2,
    title: 'A new device signed in',
    intents: ['new device', 'unknown device', 'device i dont know'],
    action: 'open_bantay',
    text: 'Review the new sign-in in Bantay.',
    detail:
      'Choose It was me to trust the device, or Not me to lock your account and open a case. Chat never shows full device details.',
    taglish: 'Susiha ang bag-ong sign-in sa Bantay.',
    detailTaglish:
      'Pilia ang It was me aron ma-trust ang device, o Not me aron ma-lock ang account ug maablihan og case. Wala ipakita sa chat ang tibuok details sa device.',
  },
  {
    id: 'hide-balance',
    version: 2,
    title: 'Hide balances',
    intents: ['hide balance', 'privacy', 'show balance', 'how do i hide my balance'],
    action: 'open_profile_security',
    text: 'Hide balances keeps amounts private across the app.',
    detail:
      'Turn it on in Profile, then Settings, and off in the same place. Bantay chat hides amounts too; any card shown follows this setting.',
    taglish: 'Ang Hide balances nagtago sa amounts sa tibuok app.',
    detailTaglish:
      'I-on kini sa Profile, dayon Settings, ug i-off sa samang dapit. Gitago usab sa Bantay chat ang amounts; ang bisan unsang card nagsunod niini.',
  },
  {
    id: 'report-not-me',
    version: 2,
    title: 'Report an event as not mine',
    intents: ['not me', 'i didnt do this', 'report suspicious event'],
    action: 'open_bantay',
    text: 'Choose Not me on the event in Bantay to report it.',
    detail:
      'Confirm to lock your account and open a security case for staff. Choose It was me only if you recognise the event. Chat cannot change the event for you.',
    taglish: 'Pilia ang Not me sa event sa Bantay aron i-report kini.',
    detailTaglish:
      'I-confirm aron ma-lock ang account ug maablihan og security case para sa staff. Pilia ang It was me kung kila nimo ang event. Dili mausab sa chat ang event.',
  },
  {
    id: 'two-step',
    version: 2,
    title: 'Turn on two-step verification',
    intents: [
      'two step',
      'two-step',
      'mfa',
      'authenticator',
      'otp setup',
      'how do i turn on two-step',
      'unsaon pag-on ang two-step',
      'paano i-on ang two-step',
    ],
    action: 'open_profile_security',
    text: 'Set up two-step verification in Profile, then Security.',
    detail:
      'Use an authenticator app. Every payment then asks for a code as well as your password. Keep your setup key private; Bantay never asks for a code in chat.',
    taglish: 'I-set up ang two-step verification sa Profile, dayon Security.',
    detailTaglish:
      'Gamita ang authenticator app. Matag payment mangayo og code dugang sa password. Itago ang setup key; ang Bantay dili mangayo og code sa chat.',
  },
  {
    id: 'safety-tips',
    version: 2,
    title: 'Safety tips',
    intents: ['safety tips', 'safety tip', 'stay safe', 'keep my account safe'],
    action: 'open_bantay',
    text: 'Never share your password, code or card number with anyone.',
    detail:
      "Review new devices in Bantay and choose It was me or Not me. Keep two-step verification on. Before confirming a payment, check the payee's last four digits. Bantay never asks for a code in chat.",
    taglish: 'Ayaw ipaambit ang password, code, o card number bisan kang kinsa.',
    detailTaglish:
      'Susiha ang bag-ong device sa Bantay ug pilia ang It was me o Not me. I-on ang two-step verification. Sa dili pa mo-confirm, susiha ang upat ka digit sa payee. Ang Bantay dili mangayo og code sa chat.',
  },
];

function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Deterministic alias match. A tie or a weak match is treated as no match. */
export function findChatArticle(
  message: string,
  _language: ChatLanguage = 'english'
): ChatHelpArticle | null {
  const text = normalise(message);
  if (!text) return null;
  const scored = BANTAY_CHAT_ARTICLES.map((article) => {
    let score = 0;
    for (const intent of article.intents) {
      const needle = normalise(intent);
      if (needle && text.includes(needle)) score += needle.length;
    }
    if (text.includes(normalise(article.id.replace(/-/g, ' ')))) score += 8;
    return { article, score };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  if (!best || best.score < 4) return null;
  if (scored[1] && scored[1].score === best.score) return null;
  return best.article;
}

/**
 * Curated lead only. When an approved card variant exists, the server uses it
 * rather than asking the model to repeat values already shown in the card.
 */
export function chatArticleText(
  article: ChatHelpArticle,
  language: ChatLanguage,
  cardPresent = false
): string {
  if (language === 'filipino') {
    return (
      (!cardPresent && article.filipinoWithoutCard) ||
      article.filipino ||
      article.taglish ||
      article.text
    );
  }
  if (language === 'cebuano' || String(language) === 'taglish') {
    return (
      (!cardPresent && (article.cebuanoWithoutCard || article.taglishWithoutCard)) ||
      article.cebuano ||
      article.taglish ||
      article.text
    );
  }
  return (!cardPresent && article.textWithoutCard) || article.text;
}

/** Server-built Show more copy. Never generated or shortened by the model. */
export function chatArticleDetail(
  article: ChatHelpArticle,
  language: ChatLanguage
): string | null {
  const detail =
    language === 'filipino'
      ? article.detailFilipino || article.detail
      : language === 'cebuano' || String(language) === 'taglish'
        ? article.detailCebuano || article.detailTaglish || article.detail
        : article.detail;
  return typeof detail === 'string' && detail.trim() ? detail : null;
}

export function chatArticleCacheKey(
  article: ChatHelpArticle,
  language: ChatLanguage,
  contextVersion: string,
  cardPresent = false
): string {
  return `${article.id}:${article.version}:${language}:${cardPresent ? 'card' : 'plain'}:${contextVersion}`;
}

export interface ChatArticleCache {
  get(key: string): string | null;
  set(key: string, value: string): void;
  readonly size: number;
}

/** In-memory article answers only; user-specific model replies are never cached. */
export function createChatArticleCache(
  now: () => number = Date.now,
  ttlMs = BANTAY_CHAT_CACHE_TTL_MS,
  max = BANTAY_CHAT_CACHE_MAX
): ChatArticleCache {
  const entries = new Map<string, { value: string; expires: number }>();
  return {
    get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      if (entry.expires <= now()) {
        entries.delete(key);
        return null;
      }
      return entry.value;
    },
    set(key, value) {
      if (entries.has(key)) entries.delete(key);
      while (entries.size >= max) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) break;
        entries.delete(oldest);
      }
      entries.set(key, { value, expires: now() + ttlMs });
    },
    get size() {
      return entries.size;
    },
  };
}
