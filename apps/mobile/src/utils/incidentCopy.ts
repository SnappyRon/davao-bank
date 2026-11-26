/**
 * Phase 8 trust + incident copy. Fixed, app-owned strings from
 * `phase-8-bantay-trust-content.md`. The model never writes or paraphrases
 * these, and no detection detail or guarantee is included.
 */

export interface LocalizedCopy {
  en: string;
  fil: string;
  ceb: string;
}

export const BANK_INCIDENT_NOTICE: LocalizedCopy = {
  en: 'Davao Bank is checking an issue across the app. Outgoing money is paused for everyone. Your balance is unchanged. We will never ask you to move money.',
  fil: 'May sinusuring isyu ang Davao Bank sa buong app. Ang paglabas ng pera ay naka-pause para sa lahat. Hindi nagbago ang iyong balance. Hindi kami hihingi ng paglipat ng pera.',
  ceb: 'Adunay gisusi nga isyu sa Davao Bank sa tibuok app. Ang paggula sa kwarta gipause para sa tanan. Wala mausab ang imong balance. Dili kami mangayo og pagbalhin og kwarta.',
};

export const BANK_INCIDENT_HOME_BANNER = {
  title: {
    en: 'Bank-wide safety pause',
    fil: 'Pausing ligtas sa buong bangko',
    ceb: 'Pahulay sa kaluwasan sa tibuok bank',
  },
  body: {
    en: 'Davao Bank is checking an issue across the app. Outgoing money is paused while staff review it. Your balance has not moved.',
    fil: 'May sinusuring isyu ang Davao Bank sa buong app. Naka-pause ang paglabas ng pera habang sinusuri ito ng staff. Hindi gumalaw ang iyong balance.',
    ceb: 'Adunay gisusi nga isyu sa Davao Bank sa tibuok app. Gipause ang paggula sa kwarta samtang gisusi kini sa staff. Wala mausab ang imong balance.',
  },
  action: {
    en: 'What this means',
    fil: 'Ano ang ibig sabihin',
    ceb: 'Unsay buot ipasabot',
  },
} as const;

export const BANK_INCIDENT_KADA = {
  bubble: {
    en: 'Bank-wide pause in effect. Outgoing money is paused for everyone. Davao Bank will never ask you to move money.',
    fil: 'May bank-wide pause. Naka-pause ang paglabas ng pera para sa lahat. Hindi hihingi ang Davao Bank ng paglipat ng pera.',
    ceb: 'Adunay pause sa tibuok bank. Gipause ang paggula sa kwarta para sa tanan. Dili mangayo ang Davao Bank og pagbalhin og kwarta.',
  },
  mascotLabel: {
    en: 'Bantay, bank-wide pause',
    fil: 'Bantay, pausing sa buong bangko',
    ceb: 'Bantay, pause sa tibuok bank',
  },
} as const;

export const BANK_INCIDENT_MONEY_GATE = {
  title: {
    en: 'Money is paused during a bank-wide check',
    fil: 'Naka-pause ang pera habang may pagsusuri sa buong bangko',
    ceb: 'Gipause ang kwarta samtang adunay pagsusi sa tibuok bank',
  },
  body: {
    en: 'Davao Bank is reviewing an issue across the app. You cannot send money right now. Your balance is unchanged and no action is needed. Davao Bank will never ask you to move money.',
    fil: 'May sinusuring isyu ang Davao Bank sa buong app. Hindi ka makapadala ng pera ngayon. Hindi nagbago ang iyong balance at walang kailangang gawin. Hindi hihingi ang Davao Bank ng paglipat ng pera.',
    ceb: 'Adunay gisusi nga isyu sa Davao Bank sa tibuok app. Dili ka makapadala og kwarta karon. Wala mausab ang imong balance ug wala kay kailangang buhaton. Dili mangayo ang Davao Bank og pagbalhin og kwarta.',
  },
  link: {
    en: 'Read the notice',
    fil: 'Basahin ang abiso',
    ceb: 'Basaha ang pahibalo',
  },
} as const;

export const BANK_INCIDENT_INBOX = {
  start: {
    title: {
      en: 'Bank-wide safety pause',
      fil: 'Pausing ligtas sa buong bangko',
      ceb: 'Pahulay sa kaluwasan sa tibuok bank',
    },
    message: {
      en: 'Staff are reviewing a bank-wide issue. Outgoing money is paused for everyone. No action is needed from you. Davao Bank will never ask you to move money.',
      fil: 'Sinusuri ng staff ang isyu sa buong bangko. Naka-pause ang paglabas ng pera para sa lahat. Walang kailangang gawin. Hindi hihingi ang Davao Bank ng paglipat ng pera.',
      ceb: 'Gisusi sa staff ang isyu sa tibuok bank. Gipause ang paggula sa kwarta para sa tanan. Wala ka’y kailangang buhaton. Dili mangayo ang Davao Bank og pagbalhin og kwarta.',
    },
  },
  end: {
    title: {
      en: 'Bank-wide check finished',
      fil: 'Tapos na ang pagsusuri sa buong bangko',
      ceb: 'Tapos na ang pagsusi sa tibuok bank',
    },
    message: {
      en: 'The safety pause has ended. Outgoing money is available again. No money was moved by the bank.',
      fil: 'Tapos na ang pausing ligtas. Available na muli ang paglabas ng pera. Walang perang ginagalaw ang bangko.',
      ceb: 'Tapos na ang pahulay sa kaluwasan. Magagamit na ang paggula sa kwarta. Walang kwartang ginalaw ang bangko.',
    },
  },
} as const;

/** Backend notification types (Stage 8W) plus the spec's named inbox types. */
export const BANK_INCIDENT_NOTIFICATION_TYPES = [
  'bank_incident',
  'bank_incident_resolved',
  'bantay_bank_incident_start',
  'bantay_bank_incident_end',
] as const;

export const BANK_INCIDENT_START_NOTIFICATION_TYPES = [
  'bank_incident',
  'bantay_bank_incident_start',
] as const;

export const BANK_INCIDENT_END_NOTIFICATION_TYPES = [
  'bank_incident_resolved',
  'bantay_bank_incident_end',
] as const;

export const BANK_INCIDENT_TILE_LABEL = 'Money paused';
export const BANK_INCIDENT_BANNER_TEST_ID = 'bank-incident-banner';
export const BANK_INCIDENT_GATE_TEST_ID = 'bank-incident-money-gate';

export interface TrustSection {
  id: string;
  heading: string;
  body: string;
}

export const BANTAY_PROTECT_INTRO: LocalizedCopy = {
  en: 'A short guide to the checks Bantay uses.',
  fil: 'Maikling gabay sa mga pagsusuri ng Bantay.',
  ceb: 'Mubo nga giya sa mga pagsusi sa Bantay.',
};

export const BANTAY_PROTECT_SECTIONS: readonly TrustSection[] = [
  {
    id: 'sign-in',
    heading: 'Checking when you sign in',
    body: 'Bantay looks for signs that a sign-in may not be yours, such as a new device or repeated failed attempts. When something looks unusual, it asks you to confirm before letting the sign-in continue.',
  },
  {
    id: 'payment-code',
    heading: 'A code on every payment',
    body: 'Every payment asks for a code from your authenticator app as well as your password. That code changes each time and stays on your device. Bantay never asks you for it in chat.',
  },
  {
    id: 'risky-payment',
    heading: 'Extra checks on risky payments',
    body: 'If a payment looks different from what you usually do, Bantay pauses it and asks you to check the payee and amount. Nothing moves until you confirm it was you.',
  },
  {
    id: 'protective-freeze',
    heading: 'Automatic protective freeze',
    body: 'When Bantay sees several worrying signs together, it can freeze outgoing money on its own. You can still sign in. Davao Bank will never ask you to move money to stay safe.',
  },
  {
    id: 'bank-pause',
    heading: 'A bank-wide pause during incidents',
    body: 'If staff are investigating a bank-wide problem, outgoing money can be paused for everyone while they check. This is a safety pause, not a sign that your money is gone.',
  },
  {
    id: 'what-you-can-do',
    heading: 'What you can do — and never do',
    body: 'Keep two-step verification on, review new devices in Bantay, and check payee details before you confirm. Never move money because someone says it is safer. Davao Bank is a capstone bank using play money with no deposit insurance.',
  },
];

export const BANTAY_PROTECT_FOOTER =
  'Davao Bank is an academic capstone app. Balances are play money; there is no real bank account or deposit insurance.';

export function isBankIncidentNotificationType(type: string | null | undefined): boolean {
  return BANK_INCIDENT_NOTIFICATION_TYPES.includes(
    type as (typeof BANK_INCIDENT_NOTIFICATION_TYPES)[number]
  );
}
