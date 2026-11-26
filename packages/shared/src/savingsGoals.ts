import type { SupabaseClient } from '@supabase/supabase-js';
import { toUserMessage } from './utils/errors';

export type SavingsGoalStatus = 'active' | 'archived';

export const TIME_DEPOSIT_TERMS = [30, 60, 90, 180, 360] as const;
export type TimeDepositTermDays = (typeof TIME_DEPOSIT_TERMS)[number];

export const TIME_DEPOSIT_RATES_BPS: Record<TimeDepositTermDays, number> = {
  30: 325,
  60: 350,
  90: 375,
  180: 400,
  360: 450,
};

export const MIN_TIME_DEPOSIT_CENTS = 100_000; // ₱1,000.00
export const MAX_TIME_DEPOSIT_CENTS = 10_000_000_000; // ₱100,000,000.00
export const MAX_GOAL_AMOUNT_CENTS = 100_000_000_000; // ₱1,000,000,000.00
export const DEFAULT_GOAL_RATE_BPS = 250; // 2.50% p.a.

export interface SavingsProjectionRow {
  month_index: number;
  date: string;
  principal_cents: number;
  cumulative_deposits_cents: number;
  cumulative_interest_cents: number;
  projected_balance_cents: number;
}

export interface SavingsProjection {
  as_of_date: string;
  interest_model: 'simple';
  annual_rate_bps: number;
  annual_rate_percent: number;
  current_amount_cents: number;
  target_amount_cents: number;
  monthly_deposit_cents: number;
  months_to_target: number;
  total_deposits_cents: number;
  projected_interest_cents: number;
  projected_amount_cents: number;
  shortfall_cents: number;
  progress_bps: number;
  progress_percent: number;
  on_track: boolean;
  estimated_months_to_goal: number | null;
  projected_completion_date: string | null;
  schedule: SavingsProjectionRow[];
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount_cents: number;
  target_date: string;
  monthly_deposit_cents: number;
  annual_rate_bps: number;
  annual_rate_percent: number;
  linked_account_id: string | null;
  linked_account_last4: string | null;
  linked_account_type: string | null;
  current_amount_cents: number;
  months_to_target: number;
  projected_interest_cents: number;
  projected_amount_cents: number;
  shortfall_cents: number;
  progress_bps: number;
  progress_percent: number;
  on_track: boolean;
  estimated_months_to_goal: number | null;
  projected_completion_date: string | null;
  projection: SavingsProjection;
  status: SavingsGoalStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateSavingsGoalParams {
  name: string;
  targetAmountCents: number;
  targetDate: string;
  monthlyDepositCents?: number;
  linkedAccountId?: string | null;
  annualRateBps?: number;
}

export interface UpdateSavingsGoalParams {
  id: string;
  name?: string | null;
  targetAmountCents?: number | null;
  targetDate?: string | null;
  monthlyDepositCents?: number | null;
  linkedAccountId?: string | null;
  clearLinkedAccount?: boolean;
  annualRateBps?: number | null;
  status?: SavingsGoalStatus | null;
}

export interface ArchiveSavingsGoalResult {
  success: boolean;
  id: string;
  status: 'archived';
}

export interface DeleteSavingsGoalResult {
  success: boolean;
  id: string;
  deleted: boolean;
}

export interface TimeDepositQuote {
  principal_cents: number;
  term_days: TimeDepositTermDays;
  annual_rate_bps: number;
  annual_rate_percent: number;
  projected_interest_cents: number;
  maturity_amount_cents: number;
  as_of_date: string;
  maturity_date: string;
  day_count_basis: number;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function getManilaTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function addMonthsIso(isoDate: string, months: number): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const totalMonths = year * 12 + monthIndex + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDayInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  return toIsoDate(new Date(targetYear, targetMonth, Math.min(day, maxDayInMonth)));
}

export function addDaysIso(isoDate: string, days: number): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function isValidCalendarIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

function monthsBetweenDates(asOfIso: string, targetIso: string): number {
  if (targetIso <= asOfIso) return 0;
  const a = ISO_DATE_RE.exec(asOfIso);
  const b = ISO_DATE_RE.exec(targetIso);
  if (!a || !b) return 0;
  let years = Number(b[1]) - Number(a[1]);
  let months = Number(b[2]) - Number(a[2]);
  let days = Number(b[3]) - Number(a[3]);
  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(Number(b[1]), Number(b[2]) - 1, 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return years * 12 + months + (days > 0 ? 1 : 0);
}

/**
 * Pure closed-form simple-interest projection matching `_compute_savings_projection`
 * in `20261129200000_phase9_savings_goals.sql`.
 */
export function computeSavingsProjectionLocal(params: {
  currentCents: number;
  targetAmountCents: number;
  targetDate: string;
  monthlyDepositCents?: number;
  annualRateBps?: number;
  asOfDate?: string;
}): SavingsProjection {
  const asOfDate = params.asOfDate ?? getManilaTodayIso();
  const current = Math.max(Math.trunc(params.currentCents || 0), 0);
  const target = Math.max(Math.trunc(params.targetAmountCents || 0), 0);
  const monthly = Math.max(Math.trunc(params.monthlyDepositCents ?? 0), 0);
  const rateBps = params.annualRateBps ?? DEFAULT_GOAL_RATE_BPS;

  const monthsToTarget = isValidCalendarIsoDate(params.targetDate)
    ? monthsBetweenDates(asOfDate, params.targetDate.trim())
    : 0;

  const calcInterest = (m: number) =>
    Math.round(((m * current + ((m * (m - 1)) / 2) * monthly) * rateBps) / 120_000);

  const totalDepositsCents = monthsToTarget * monthly;
  const projectedInterestCents = calcInterest(monthsToTarget);
  const projectedAmountCents = current + totalDepositsCents + projectedInterestCents;
  const shortfallCents = Math.max(target - projectedAmountCents, 0);
  const progressBps =
    target > 0 ? Math.min(10_000, Math.floor((current * 10_000) / target)) : 0;
  const onTrack = target > 0 && projectedAmountCents >= target;

  let estimatedMonths: number | null = null;
  let projectedCompletionDate: string | null = null;
  if (target > 0 && current >= target) {
    estimatedMonths = 0;
    projectedCompletionDate = asOfDate;
  } else if (target > 0 && (monthly > 0 || (current > 0 && rateBps > 0))) {
    for (let m = 1; m <= 600; m++) {
      const bal = current + m * monthly + calcInterest(m);
      if (bal >= target) {
        estimatedMonths = m;
        projectedCompletionDate = addMonthsIso(asOfDate, m);
        break;
      }
    }
  }

  const scheduleCap = Math.min(monthsToTarget, 120);
  const schedule: SavingsProjectionRow[] = [];
  for (let m = 1; m <= scheduleCap; m++) {
    const cumDeposits = m * monthly;
    const cumInterest = calcInterest(m);
    schedule.push({
      month_index: m,
      date: addMonthsIso(asOfDate, m),
      principal_cents: current + cumDeposits,
      cumulative_deposits_cents: cumDeposits,
      cumulative_interest_cents: cumInterest,
      projected_balance_cents: current + cumDeposits + cumInterest,
    });
  }

  return {
    as_of_date: asOfDate,
    interest_model: 'simple',
    annual_rate_bps: rateBps,
    annual_rate_percent: Number((rateBps / 100).toFixed(2)),
    current_amount_cents: current,
    target_amount_cents: target,
    monthly_deposit_cents: monthly,
    months_to_target: monthsToTarget,
    total_deposits_cents: totalDepositsCents,
    projected_interest_cents: projectedInterestCents,
    projected_amount_cents: projectedAmountCents,
    shortfall_cents: shortfallCents,
    progress_bps: progressBps,
    progress_percent: Number((progressBps / 100).toFixed(2)),
    on_track: onTrack,
    estimated_months_to_goal: estimatedMonths,
    projected_completion_date: projectedCompletionDate,
    schedule,
  };
}

/**
 * Pure time-deposit quote calculation matching `quote_time_deposit` (actual/360 basis).
 */
export function computeTimeDepositQuotesLocal(
  principalCents: number,
  termDays: TimeDepositTermDays | null = null,
  asOfDate: string = getManilaTodayIso()
): TimeDepositQuote[] {
  const principal = Math.trunc(principalCents);
  if (principal < MIN_TIME_DEPOSIT_CENTS || principal > MAX_TIME_DEPOSIT_CENTS) {
    return [];
  }
  const terms = termDays ? [termDays] : [...TIME_DEPOSIT_TERMS];
  return terms.map((term) => {
    const rateBps = TIME_DEPOSIT_RATES_BPS[term];
    const interest = Math.round((principal * rateBps * term) / 3_600_000);
    return {
      principal_cents: principal,
      term_days: term,
      annual_rate_bps: rateBps,
      annual_rate_percent: Number((rateBps / 100).toFixed(2)),
      projected_interest_cents: interest,
      maturity_amount_cents: principal + interest,
      as_of_date: asOfDate,
      maturity_date: addDaysIso(asOfDate, term),
      day_count_basis: 360,
    };
  });
}

export interface SavingsGoalDraftInput {
  name: string;
  targetAmountCents: number;
  targetDate: string;
  monthlyDepositCents: number;
  isEdit?: boolean;
  originalTargetDate?: string;
  todayIso?: string;
}

export type SavingsGoalFieldErrors = Partial<
  Record<'name' | 'targetAmount' | 'targetDate' | 'monthlyDeposit', string>
>;

export function validateSavingsGoalDraft(
  draft: SavingsGoalDraftInput
): SavingsGoalFieldErrors {
  const errors: SavingsGoalFieldErrors = {};
  const today = draft.todayIso ?? getManilaTodayIso();
  const maxDate = addMonthsIso(today, 360); // 30 years
  const trimmedName = draft.name.trim();

  if (trimmedName.length < 1 || trimmedName.length > 60) {
    errors.name = 'Enter a goal name between 1 and 60 characters.';
  }

  if (
    !Number.isFinite(draft.targetAmountCents) ||
    draft.targetAmountCents <= 0 ||
    draft.targetAmountCents > MAX_GOAL_AMOUNT_CENTS
  ) {
    errors.targetAmount = 'Enter a target amount greater than ₱0.00.';
  }

  const trimmedDate = draft.targetDate.trim();
  if (!trimmedDate || !isValidCalendarIsoDate(trimmedDate)) {
    errors.targetDate = 'Enter a valid date (YYYY-MM-DD).';
  } else {
    const dateChanged = !draft.isEdit || trimmedDate !== draft.originalTargetDate;
    if (dateChanged && trimmedDate < today) {
      errors.targetDate = 'Choose today or a future date.';
    } else if (dateChanged && trimmedDate > maxDate) {
      errors.targetDate = 'Choose a target date within 30 years.';
    }
  }

  if (
    !Number.isFinite(draft.monthlyDepositCents) ||
    draft.monthlyDepositCents < 0 ||
    draft.monthlyDepositCents > MAX_GOAL_AMOUNT_CENTS
  ) {
    errors.monthlyDeposit = 'Planned monthly deposit cannot be negative.';
  }

  return errors;
}

export function toSavingsGoalErrorMessage(
  error: unknown,
  mode: 'load' | 'action' = 'action'
): string {
  const raw =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('maximum of 50 active savings goals')) {
    return 'You can have up to 50 active savings goals. Archive a goal first.';
  }
  if (lower.includes('savings goal not found')) {
    return 'This savings goal could not be found.';
  }
  if (lower.includes('target date must be today or in the future')) {
    return 'Choose today or a future target date.';
  }
  if (lower.includes('more than 30 years ahead') || lower.includes('within 30 years')) {
    return 'Choose a target date within 30 years.';
  }
  if (lower.includes('between 1 and 60 characters')) {
    return 'Enter a goal name between 1 and 60 characters.';
  }
  if (lower.includes('linked account is not active')) {
    return 'Choose an active Davao Bank account.';
  }
  if (lower.includes('principal must be between')) {
    return 'Enter an amount from ₱1,000.00 to ₱100,000,000.00.';
  }
  if (lower.includes('suspended')) {
    return 'Your profile cannot use this feature right now.';
  }

  return toUserMessage(error, mode === 'load' ? 'load' : 'account');
}

function toNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeProjection(raw: unknown): SavingsProjection {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSched = Array.isArray(p.schedule) ? p.schedule : [];
  return {
    as_of_date: String(p.as_of_date ?? ''),
    interest_model: 'simple',
    annual_rate_bps: toNum(p.annual_rate_bps, DEFAULT_GOAL_RATE_BPS),
    annual_rate_percent: toNum(p.annual_rate_percent, 2.5),
    current_amount_cents: toNum(p.current_amount_cents, 0),
    target_amount_cents: toNum(p.target_amount_cents, 0),
    monthly_deposit_cents: toNum(p.monthly_deposit_cents, 0),
    months_to_target: toNum(p.months_to_target, 0),
    total_deposits_cents: toNum(p.total_deposits_cents, 0),
    projected_interest_cents: toNum(p.projected_interest_cents, 0),
    projected_amount_cents: toNum(p.projected_amount_cents, 0),
    shortfall_cents: toNum(p.shortfall_cents, 0),
    progress_bps: toNum(p.progress_bps, 0),
    progress_percent: toNum(p.progress_percent, 0),
    on_track: Boolean(p.on_track),
    estimated_months_to_goal:
      p.estimated_months_to_goal === null || p.estimated_months_to_goal === undefined
        ? null
        : toNum(p.estimated_months_to_goal, 0),
    projected_completion_date:
      typeof p.projected_completion_date === 'string'
        ? p.projected_completion_date
        : null,
    schedule: rawSched.map((item) => {
      const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        month_index: toNum(r.month_index, 1),
        date: String(r.date ?? ''),
        principal_cents: toNum(r.principal_cents, 0),
        cumulative_deposits_cents: toNum(r.cumulative_deposits_cents, 0),
        cumulative_interest_cents: toNum(r.cumulative_interest_cents, 0),
        projected_balance_cents: toNum(r.projected_balance_cents, 0),
      };
    }),
  };
}

function normalizeGoal(raw: unknown): SavingsGoal {
  const g = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const projection = normalizeProjection(g.projection);
  return {
    id: String(g.id ?? ''),
    user_id: String(g.user_id ?? ''),
    name: String(g.name ?? ''),
    target_amount_cents: toNum(g.target_amount_cents, 0),
    target_date: String(g.target_date ?? ''),
    monthly_deposit_cents: toNum(g.monthly_deposit_cents, 0),
    annual_rate_bps: toNum(g.annual_rate_bps, DEFAULT_GOAL_RATE_BPS),
    annual_rate_percent: toNum(g.annual_rate_percent, 2.5),
    linked_account_id:
      typeof g.linked_account_id === 'string' ? g.linked_account_id : null,
    linked_account_last4:
      typeof g.linked_account_last4 === 'string' ? g.linked_account_last4 : null,
    linked_account_type:
      typeof g.linked_account_type === 'string' ? g.linked_account_type : null,
    current_amount_cents: toNum(g.current_amount_cents, 0),
    months_to_target: toNum(g.months_to_target, 0),
    projected_interest_cents: toNum(g.projected_interest_cents, 0),
    projected_amount_cents: toNum(g.projected_amount_cents, 0),
    shortfall_cents: toNum(g.shortfall_cents, 0),
    progress_bps: toNum(g.progress_bps, 0),
    progress_percent: toNum(g.progress_percent, 0),
    on_track: Boolean(g.on_track),
    estimated_months_to_goal:
      g.estimated_months_to_goal === null || g.estimated_months_to_goal === undefined
        ? null
        : toNum(g.estimated_months_to_goal, 0),
    projected_completion_date:
      typeof g.projected_completion_date === 'string'
        ? g.projected_completion_date
        : null,
    projection,
    status: g.status === 'archived' ? 'archived' : 'active',
    created_at: String(g.created_at ?? ''),
    updated_at: String(g.updated_at ?? ''),
  };
}

function normalizeTimeDepositQuote(raw: unknown): TimeDepositQuote {
  const q = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const term = toNum(q.term_days, 30) as TimeDepositTermDays;
  return {
    principal_cents: toNum(q.principal_cents, 0),
    term_days: term,
    annual_rate_bps: toNum(q.annual_rate_bps, 325),
    annual_rate_percent: toNum(q.annual_rate_percent, 3.25),
    projected_interest_cents: toNum(q.projected_interest_cents, 0),
    maturity_amount_cents: toNum(q.maturity_amount_cents, 0),
    as_of_date: String(q.as_of_date ?? ''),
    maturity_date: String(q.maturity_date ?? ''),
    day_count_basis: toNum(q.day_count_basis, 360),
  };
}

export async function fetchMySavingsGoals(
  client: SupabaseClient,
  status?: SavingsGoalStatus | null
): Promise<{ data: SavingsGoal[] | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('list_my_savings_goals', {
      p_status: status ?? null,
    });
    if (error) return { data: null, error: error.message };
    const rows = Array.isArray(data) ? data.map(normalizeGoal) : [];
    return { data: rows, error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function createSavingsGoal(
  client: SupabaseClient,
  params: CreateSavingsGoalParams
): Promise<{ data: SavingsGoal | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('create_savings_goal', {
      p_name: params.name,
      p_target_amount_cents: params.targetAmountCents,
      p_target_date: params.targetDate,
      p_monthly_deposit_cents: params.monthlyDepositCents ?? 0,
      p_linked_account_id: params.linkedAccountId ?? null,
      p_annual_rate_bps: params.annualRateBps ?? DEFAULT_GOAL_RATE_BPS,
    });
    if (error) return { data: null, error: error.message };
    return { data: normalizeGoal(data), error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function updateSavingsGoal(
  client: SupabaseClient,
  params: UpdateSavingsGoalParams
): Promise<{ data: SavingsGoal | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('update_savings_goal', {
      p_id: params.id,
      p_name: params.name ?? null,
      p_target_amount_cents: params.targetAmountCents ?? null,
      p_target_date: params.targetDate ?? null,
      p_monthly_deposit_cents: params.monthlyDepositCents ?? null,
      p_linked_account_id: params.linkedAccountId ?? null,
      p_clear_linked_account: params.clearLinkedAccount ?? false,
      p_annual_rate_bps: params.annualRateBps ?? null,
      p_status: params.status ?? null,
    });
    if (error) return { data: null, error: error.message };
    return { data: normalizeGoal(data), error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function archiveSavingsGoal(
  client: SupabaseClient,
  id: string
): Promise<{ data: ArchiveSavingsGoalResult | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('archive_savings_goal', {
      p_id: id,
    });
    if (error) return { data: null, error: error.message };
    return { data: data as ArchiveSavingsGoalResult, error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function deleteSavingsGoal(
  client: SupabaseClient,
  id: string
): Promise<{ data: DeleteSavingsGoalResult | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('delete_savings_goal', {
      p_id: id,
    });
    if (error) return { data: null, error: error.message };
    return { data: data as DeleteSavingsGoalResult, error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function projectSavingsGoal(
  client: SupabaseClient,
  params: {
    currentCents: number;
    targetAmountCents: number;
    targetDate: string;
    monthlyDepositCents?: number;
    annualRateBps?: number;
  }
): Promise<{ data: SavingsProjection | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('project_savings_goal', {
      p_current_cents: params.currentCents,
      p_target_amount_cents: params.targetAmountCents,
      p_target_date: params.targetDate,
      p_monthly_deposit_cents: params.monthlyDepositCents ?? 0,
      p_annual_rate_bps: params.annualRateBps ?? DEFAULT_GOAL_RATE_BPS,
    });
    if (error) return { data: null, error: error.message };
    return { data: normalizeProjection(data), error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function quoteTimeDeposit(
  client: SupabaseClient,
  principalCents: number,
  termDays: TimeDepositTermDays | null = null
): Promise<{ data: TimeDepositQuote[] | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('quote_time_deposit', {
      p_principal_cents: principalCents,
      p_term_days: termDays,
    });
    if (error) return { data: null, error: error.message };
    const rows = Array.isArray(data) ? data.map(normalizeTimeDepositQuote) : [];
    return { data: rows, error: null };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
