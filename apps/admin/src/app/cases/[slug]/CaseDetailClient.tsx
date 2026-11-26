'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { formatReferenceId } from '@davao-bank/shared';
import { sentenceCase } from '@/lib/dashboardDisplay';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Select,
  StatusBadge,
  Toast,
} from '@/components/ui';
import {
  setCaseAccountStatusAction,
  unlockSecurityCaseUserAction,
  updateSecurityCaseAction,
} from '../../actions';
import {
  CASE_STATUSES,
  caseStatusVariant,
  eventSeverityVariant,
  eventSignals,
  eventTitle,
  formatEventTime,
  getUnlockEvent,
  isAccountUnlocked,
  isCaseStatus,
  isProtectiveLockCase,
  maskAccountNumber,
  maskCustomerName,
  maskEmail,
  PROTECTIVE_LOCK_BADGE,
  PROTECTIVE_UNLOCK_BADGE,
  protectiveLockBadgeVariant,
  protectiveUnlockBadgeVariant,
  type CaseAccount,
  type CaseCustomer,
  type SecurityCaseDetail,
  type SecurityCaseEvent,
  type SecurityCaseStatus,
} from '@/lib/securityCases';
import styles from '../Cases.module.css';

interface CaseDetailClientProps {
  detail: SecurityCaseDetail;
  customer: CaseCustomer | null;
  receivingAccount: CaseAccount | null;
}

interface Feedback {
  type: 'success' | 'error';
  message: string;
}

type ActionResult = { success: boolean; data?: unknown; error?: string };

const STATUS_OPTIONS = CASE_STATUSES.map((status) => ({
  value: status,
  label: sentenceCase(status),
}));

const protectiveLockEvent = (detail: SecurityCaseDetail) =>
  detail.events.find((event) => event.kind === 'protective_lock');

function groupRepeatedEvents(events: SecurityCaseEvent[]): Array<{
  event: SecurityCaseEvent;
  count: number;
  isGrouped: boolean;
}> {
  const result: Array<{
    event: SecurityCaseEvent;
    count: number;
    isGrouped: boolean;
  }> = [];

  for (const event of events) {
    const last = result[result.length - 1];
    if (
      last &&
      last.event.kind === event.kind &&
      last.event.severity === event.severity &&
      JSON.stringify(last.event.facts) === JSON.stringify(event.facts)
    ) {
      last.count += 1;
      last.isGrouped = true;
    } else {
      result.push({ event, count: 1, isGrouped: false });
    }
  }

  return result;
}

export function CaseDetailClient({
  detail,
  customer,
  receivingAccount,
}: CaseDetailClientProps) {
  const router = useRouter();
  const [status, setStatus] = useState<SecurityCaseStatus>(detail.case.status);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [accountAction, setAccountAction] = useState<'frozen' | 'active' | null>(null);
  const [timelineOrder, setTimelineOrder] = useState<'newest' | 'oldest'>('newest');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const isProtectiveLock = isProtectiveLockCase(detail);
  const isUnlocked = isAccountUnlocked(detail);
  const protectiveEvent = protectiveLockEvent(detail);
  const unlockEvent = getUnlockEvent(detail);

  const applyResult = (result: ActionResult, successMessage: string) => {
    if (!result.success) {
      setFeedback({
        type: 'error',
        message: result.error || 'That action could not be completed.',
      });
      return;
    }
    setFeedback({ type: 'success', message: successMessage });
    router.refresh();
  };

  const saveUpdate = async () => {
    setBusy(true);
    try {
      const result = await updateSecurityCaseAction(detail.case.id, status, note);
      if (result.success) setNote('');
      applyResult(result, 'Case updated.');
    } finally {
      setBusy(false);
    }
  };

  const accountNextStatus: 'frozen' | 'active' | null =
    accountAction || (receivingAccount?.status === 'active' ? 'frozen' : null);

  // Focus the note textarea when case is unlocked and status is pre-set to resolved
  useEffect(() => {
    if (isUnlocked && status === 'resolved' && noteRef.current) {
      noteRef.current.focus();
    }
  }, [isUnlocked, status]);

  // Auto-set status to resolved when unlocked
  useEffect(() => {
    if (isUnlocked && status !== 'resolved') {
      setStatus('resolved');
    }
  }, [isUnlocked]);

  // Show unlock guidance when unlocked
  const showUnlockGuidance = isUnlocked && status === 'resolved' && note.trim() === '';

  const eventsToShow =
    timelineOrder === 'newest'
      ? [...detail.events].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      : [...detail.events].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        );

  const groupedEvents = groupRepeatedEvents(eventsToShow);

  return (
    <>
      {feedback ? (
        <Toast
          message={feedback.message}
          type={feedback.type}
          onClose={() => setFeedback(null)}
        />
      ) : null}

      <div className={styles.detailGrid}>
        <div className={styles.detailColumn}>
          <Card>
            <h2 className={styles.cardTitle}>Customer summary</h2>
            <dl className={styles.summaryList}>
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Customer</dt>
                <dd className={styles.summaryValue}>
                  {maskCustomerName(customer?.full_name)}
                </dd>
              </div>
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Contact</dt>
                <dd className={styles.summaryValue}>{maskEmail(customer?.email)}</dd>
              </div>
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Profile status</dt>
                <dd className={styles.summaryValue}>
                  <StatusBadge status={customer?.status || 'active'} />
                </dd>
              </div>
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Case reference</dt>
                <dd className={styles.summaryValue}>
                  {formatReferenceId(detail.case.id)}
                </dd>
              </div>
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Opened by</dt>
                <dd className={styles.summaryValue}>
                  {sentenceCase(detail.case.opened_by)}
                  {isProtectiveLock && (
                    <Badge
                      label={isUnlocked ? PROTECTIVE_UNLOCK_BADGE : PROTECTIVE_LOCK_BADGE}
                      variant={
                        isUnlocked
                          ? protectiveUnlockBadgeVariant()
                          : protectiveLockBadgeVariant()
                      }
                      className={styles.protectiveBadge}
                    />
                  )}
                </dd>
              </div>
              <div className={styles.summaryRow}>
                <dt className={styles.summaryTerm}>Current status</dt>
                <dd className={styles.summaryValue}>
                  <Badge
                    label={sentenceCase(detail.case.status)}
                    variant={caseStatusVariant(detail.case.status)}
                  />
                </dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className={styles.cardTitle}>Update case</h2>
            <div className={styles.actionStack}>
              <Select
                label="Case status"
                value={status}
                options={STATUS_OPTIONS}
                onChange={(event) => {
                  const next = event.target.value;
                  if (isCaseStatus(next)) setStatus(next);
                }}
              />
              <label className={styles.summaryTerm} htmlFor="case-staff-note">
                Staff note
              </label>
              <textarea
                ref={noteRef}
                id="case-staff-note"
                aria-label="Staff note"
                className={styles.noteInput}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={
                  showUnlockGuidance
                    ? 'What did you verify before unlocking?'
                    : 'What did the review find?'
                }
              />
              {showUnlockGuidance && (
                <p className={styles.unlockGuidance}>
                  Customer unlocked. Add what you verified and resolve the case.
                </p>
              )}
              <Button onClick={saveUpdate} disabled={busy}>
                {busy ? 'Saving…' : 'Save case update'}
              </Button>
            </div>
          </Card>

          <Card>
            <h2 className={styles.cardTitle}>Customer account</h2>
            {receivingAccount ? (
              <>
                <p className={styles.summaryValue}>
                  Receiving account {maskAccountNumber(receivingAccount.account_number)}
                </p>
                <div className={styles.actionRow}>
                  <StatusBadge status={receivingAccount.status} />
                  <Button
                    variant="secondary"
                    onClick={() => setAccountAction('active')}
                    disabled={receivingAccount.status !== 'frozen' || busy}
                  >
                    Unfreeze account
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={() => setAccountAction('frozen')}
                    disabled={receivingAccount.status !== 'active' || busy}
                  >
                    Freeze account
                  </Button>
                </div>
              </>
            ) : (
              <p className={styles.mutedText}>
                No receiving account was recorded for this case.
              </p>
            )}
          </Card>

          <Card>
            <h2 className={styles.cardTitle}>Customer lock</h2>
            {isUnlocked && unlockEvent ? (
              <div className={styles.unlockedState}>
                <Badge
                  label="Unlocked"
                  variant="success"
                  className={styles.unlockedBadge}
                />
                <p className={styles.unlockedMeta}>
                  Unlocked by staff &middot; {formatEventTime(unlockEvent.created_at)}
                </p>
                <p className={styles.mutedText}>
                  The customer can now send money again. The one-hour self-service wait
                  was not shortened.
                </p>
              </div>
            ) : (
              <>
                <p className={styles.mutedText}>
                  Release a Bantay lock only after verifying the customer. This calls the
                  staff unlock RPC; the one-hour self-service wait is never shortened.
                </p>
                <Button
                  variant="destructive"
                  onClick={() => setUnlockOpen(true)}
                  disabled={busy || unlockBusy}
                >
                  {unlockBusy ? 'Unlocking…' : 'Unlock customer'}
                </Button>
              </>
            )}
          </Card>
        </div>

        <Card>
          <div className={styles.timelineHeader}>
            <h2 className={styles.cardTitle}>Event timeline</h2>
            <div className={styles.timelineControls}>
              <Select
                value={timelineOrder}
                options={[
                  { value: 'newest', label: 'Newest first' },
                  { value: 'oldest', label: 'Oldest first' },
                ]}
                onChange={(event) =>
                  setTimelineOrder(event.target.value as 'newest' | 'oldest')
                }
                className={styles.timelineOrderSelect}
              />
            </div>
          </div>
          {detail.events.length === 0 ? (
            <p className={styles.mutedText}>No events are linked to this case.</p>
          ) : (
            <ul className={styles.timeline}>
              {groupedEvents.map((group, index) => {
                const event = group.event;
                const signals = eventSignals(event.facts);
                const isProtectiveEvent = event.kind === 'protective_lock';
                const groupKey = `${event.kind}-${event.severity}-${JSON.stringify(event.facts)}`;
                const isExpanded = expandedGroups.has(groupKey);

                return (
                  <li
                    key={`${event.id}-${index}`}
                    className={`${styles.timelineItem} ${
                      isProtectiveEvent ? styles.protectiveItem : ''
                    } ${group.isGrouped ? styles.groupedItem : ''}`}
                  >
                    <div className={styles.timelineTop}>
                      <div className={styles.timelineBadges}>
                        <Badge
                          label={
                            group.isGrouped && group.count > 1
                              ? `${eventTitle(event.kind)} \u00D7${group.count}`
                              : eventTitle(event.kind)
                          }
                          variant={isProtectiveEvent ? 'danger' : 'neutral'}
                        />
                        <Badge
                          label={sentenceCase(event.severity)}
                          variant={eventSeverityVariant(event.severity)}
                        />
                      </div>
                      <time className={styles.timelineTime} dateTime={event.created_at}>
                        {formatEventTime(event.created_at)}
                      </time>
                    </div>
                    <p className={styles.timelineSignals}>
                      Risk score: {event.score ?? 'not scored'} \u00B7 Status:{' '}
                      {sentenceCase(event.status)}
                    </p>
                    <p className={styles.timelineSignals}>
                      {signals.length
                        ? signals.join(' \u00B7 ')
                        : 'No additional signals.'}
                    </p>
                    {group.isGrouped && group.count > 1 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={styles.expandButton}
                        onClick={() => {
                          setExpandedGroups((prev) => {
                            const next = new Set(prev);
                            if (isExpanded) {
                              next.delete(groupKey);
                            } else {
                              next.add(groupKey);
                            }
                            return next;
                          });
                        }}
                        aria-expanded={isExpanded}
                        aria-controls={`group-${index}`}
                      >
                        {isExpanded ? 'Show less' : `Show all ${group.count} events`}
                      </Button>
                    )}
                    {isProtectiveEvent && protectiveEvent && (
                      <div className={styles.protectiveDetail}>
                        <h4 className={styles.protectiveDetailTitle}>
                          Signals that triggered the protective lock
                        </h4>
                        <p className={styles.protectiveDetailText}>
                          {getProtectiveLockSignals(protectiveEvent.facts).join(
                            ' \u00B7 '
                          ) || 'Multiple high-severity signals within 15 minutes'}
                        </p>
                      </div>
                    )}
                    {isExpanded && group.isGrouped && group.count > 1 && (
                      <div id={`group-${index}`} className={styles.expandedGroup}>
                        {Array.from({ length: group.count }).map((_, i) => (
                          <div key={i} className={styles.expandedEvent}>
                            <p className={styles.timelineSignals}>
                              Risk score: {event.score ?? 'not scored'} \u00B7 Status:{' '}
                              {sentenceCase(event.status)}
                            </p>
                            <p className={styles.timelineSignals}>
                              {signals.length
                                ? signals.join(' \u00B7 ')
                                : 'No additional signals.'}
                            </p>
                            <time
                              className={styles.timelineTime}
                              dateTime={event.created_at}
                            >
                              {formatEventTime(event.created_at)}
                            </time>
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog
        isOpen={unlockOpen}
        onClose={() => setUnlockOpen(false)}
        title="Unlock customer"
        description="The customer will be able to send money again immediately."
        confirmText="Unlock customer"
        onConfirm={(reason) => {
          setUnlockOpen(false);
          setUnlockBusy(true);
          void unlockSecurityCaseUserAction(detail.case.user_id, detail.case.id, reason)
            .then((result) => applyResult(result, 'Customer unlocked.'))
            .finally(() => setUnlockBusy(false));
        }}
      />

      <ConfirmDialog
        isOpen={accountAction !== null}
        onClose={() => setAccountAction(null)}
        title={accountAction === 'active' ? 'Unfreeze account' : 'Freeze account'}
        description="The case reference is recorded in the audit log."
        confirmText={accountAction === 'active' ? 'Unfreeze account' : 'Freeze account'}
        onConfirm={(reason) => {
          const nextStatus = accountNextStatus;
          setAccountAction(null);
          if (!nextStatus || !receivingAccount) return;
          setBusy(true);
          void setCaseAccountStatusAction(
            receivingAccount.account_id,
            nextStatus,
            reason,
            detail.case.id
          )
            .then((result) =>
              applyResult(
                result,
                nextStatus === 'frozen'
                  ? 'Receiving account frozen.'
                  : 'Receiving account unfrozen.'
              )
            )
            .finally(() => setBusy(false));
        }}
      />
    </>
  );
}

function getProtectiveLockSignals(facts: Record<string, unknown>): string[] {
  const signals = Array.isArray(facts?.signals) ? facts.signals : [];
  return signals
    .filter((signal): signal is string => typeof signal === 'string')
    .map((signal) => {
      const SIGNAL_LABELS: Record<string, string> = {
        code_failures: 'Failed verification codes',
        new_device: 'New device',
        signin_failures: 'Failed sign-ins',
        risky_payment_challenged: 'High-risk payment challenge',
        account_locked: 'Account locked',
      };
      return SIGNAL_LABELS[signal] || signal;
    })
    .filter((label): label is string => Boolean(label));
}
