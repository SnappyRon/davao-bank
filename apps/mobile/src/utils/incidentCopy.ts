/**
 * Phase 8 trust + incident copy. Fixed, app-owned strings from
 * `phase-8-bantay-trust-content.md`. The model never writes or paraphrases
 * these, and no detection detail or guarantee is included.
 *
 * Product decision: app UI copy is English-only. The chat service keeps the
 * frozen English/Filipino/Cebuano forms for language-aware answers.
 */
import { BANK_PAUSED_MESSAGE } from '@davao-bank/shared';

export const BANK_INCIDENT_NOTICE = BANK_PAUSED_MESSAGE;

export const BANK_INCIDENT_HOME_BANNER = {
  title: 'Bank-wide safety pause',
  body: 'Davao Bank is checking an issue across the app. Outgoing money is paused while staff review it. Your balance has not moved.',
  action: 'What this means',
} as const;

export const BANK_INCIDENT_KADA = {
  bubble:
    'Bank-wide pause in effect. Outgoing money is paused for everyone. Davao Bank will never ask you to move money.',
  mascotLabel: 'Bantay, bank-wide pause',
} as const;

export const BANK_INCIDENT_MONEY_GATE = {
  title: 'Money is paused during a bank-wide check',
  body: 'Davao Bank is reviewing an issue across the app. You cannot send money right now. Your balance is unchanged and no action is needed. Davao Bank will never ask you to move money.',
  link: 'Read the notice',
} as const;

export const BANK_INCIDENT_INBOX = {
  start: {
    title: 'Bank-wide safety pause',
    message:
      'Staff are reviewing a bank-wide issue. Outgoing money is paused for everyone. No action is needed from you. Davao Bank will never ask you to move money.',
  },
  end: {
    title: 'Bank-wide check finished',
    message:
      'The safety pause has ended. Outgoing money is available again. No money was moved by the bank.',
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

export const BANTAY_PROTECT_INTRO = 'A short guide to the checks Bantay uses.';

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
