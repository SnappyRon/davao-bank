import type { SecurityEvent } from '../hooks/usePhase8Contracts';
import { bantayEventTitle, bantayTemplate, stripAmountBands } from './bantayTemplates';

export const TIMELINE_PREVIEW_ROWS = 5;
export const TIMELINE_PAGE_SIZE = 20;

/** Settings changes older than this are history, not something to act on. */
export const ACTIONABLE_EVENT_WINDOW_MS = 24 * 60 * 60 * 1000;

const LOCK_EVENT_KINDS = new Set(['account_locked', 'protective_lock']);
const SETTINGS_EVENT_KINDS = new Set([
  'mfa_changed',
  'password_changed',
  'limit_changed',
  'new_device',
]);

export type SecurityActivityFilter = 'all' | 'needs' | 'signins' | 'payments' | 'account';

export const SECURITY_ACTIVITY_FILTERS: ReadonlyArray<{
  id: SecurityActivityFilter;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'needs', label: 'Needs attention' },
  { id: 'signins', label: 'Sign-ins' },
  { id: 'payments', label: 'Payments' },
  { id: 'account', label: 'Account' },
];

export interface SecurityTimelineGroup {
  /** Stable for the loaded set; the newest event anchors each group. */
  id: string;
  kind: string;
  dayKey: string;
  title: string;
  summary: string;
  explanation: string;
  explanationSource: 'ai' | 'template' | null;
  count: number;
  needsAttention: boolean;
  openEvent: SecurityEvent | null;
  latest: SecurityEvent;
  events: SecurityEvent[];
}

function eventDayKey(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'unknown';
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function formatEventTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function eventTimeMs(event: SecurityEvent): number {
  const time = new Date(event.created_at).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/**
 * An event is actionable only while it is unresolved and still within its
 * review window. Lock events resolved by a later unlock are never actionable.
 */
export function isEventActionable(
  event: SecurityEvent,
  events: SecurityEvent[],
  now: number = Date.now()
): boolean {
  if (event.status !== 'open') return false;
  if (LOCK_EVENT_KINDS.has(event.kind)) {
    const unlockedAfter = events.some(
      (candidate) =>
        candidate.kind === 'account_unlocked' &&
        eventTimeMs(candidate) >= eventTimeMs(event)
    );
    if (unlockedAfter) return false;
  }
  if (SETTINGS_EVENT_KINDS.has(event.kind)) {
    if (now - eventTimeMs(event) >= ACTIONABLE_EVENT_WINDOW_MS) return false;
  }
  return true;
}

/**
 * Short, kind-based one-line summary: never the stored long AI explanation,
 * and never an amount band or detection threshold.
 */
export function eventSummary(event: SecurityEvent): string {
  return stripAmountBands(bantayTemplate(event.kind, event.facts));
}

/**
 * Consecutive events of the same kind on the same local calendar day become
 * one row. Input is always newest-first; grouping never reorders the feed.
 */
export function groupSecurityEvents(events: SecurityEvent[]): SecurityTimelineGroup[] {
  const sorted = [...events].sort((a, b) => {
    const byTime = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    return byTime !== 0 ? byTime : b.id.localeCompare(a.id);
  });

  const groups: SecurityTimelineGroup[] = [];
  for (const event of sorted) {
    const dayKey = eventDayKey(event.created_at);
    const previous = groups[groups.length - 1];
    if (previous && previous.dayKey === dayKey && previous.kind === event.kind) {
      previous.events.push(event);
      // `latest` stays the first (newest) event in the sorted feed.
      previous.count = previous.events.length;
      if (isEventActionable(event, sorted)) {
        previous.needsAttention = true;
        if (!previous.openEvent) previous.openEvent = event;
      }
      continue;
    }

    const baseTitle = bantayEventTitle(event.kind);
    const explanation = stripAmountBands(
      event.explanation || bantayTemplate(event.kind, event.facts) || ''
    );
    groups.push({
      id: event.id,
      kind: event.kind,
      dayKey,
      title: baseTitle,
      summary: eventSummary(event),
      explanation,
      explanationSource: event.explanation_source,
      count: 1,
      needsAttention: isEventActionable(event, sorted),
      openEvent: isEventActionable(event, sorted) ? event : null,
      latest: event,
      events: [event],
    });
  }

  return groups.map((group) => ({
    ...group,
    title: group.count > 1 ? `${group.title} ×${group.count}` : group.title,
  }));
}

export function groupNeedsAttention(group: SecurityTimelineGroup): boolean {
  return group.needsAttention;
}

export function matchesSecurityFilter(
  group: SecurityTimelineGroup,
  filter: SecurityActivityFilter
): boolean {
  switch (filter) {
    case 'needs':
      return group.needsAttention;
    case 'signins':
      return (
        group.kind === 'new_device' ||
        group.kind === 'signin_failures' ||
        group.kind === 'code_failures'
      );
    case 'payments':
      return group.kind.includes('payment');
    case 'account':
      return (
        group.kind === 'mfa_changed' ||
        group.kind === 'password_changed' ||
        group.kind === 'limit_changed' ||
        group.kind === 'account_locked' ||
        group.kind === 'account_unlocked' ||
        group.kind === 'protective_lock'
      );
    case 'all':
    default:
      return true;
  }
}

export function filterSecurityGroups(
  groups: SecurityTimelineGroup[],
  filter: SecurityActivityFilter
): SecurityTimelineGroup[] {
  return groups.filter((group) => matchesSecurityFilter(group, filter));
}
