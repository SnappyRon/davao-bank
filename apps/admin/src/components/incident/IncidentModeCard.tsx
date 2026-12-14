'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui';
import { formatDateTime } from '@/lib/operations';
import { CardSkeleton, OpsCard, OpsError } from '@/components/operations/OpsPrimitives';
import { IncidentEndDialog, IncidentStartDialog } from './IncidentDialogs';
import { useIncidentMode } from './IncidentModeProvider';
import styles from './IncidentMode.module.css';

type DialogName = 'start' | 'end' | null;

export function IncidentModeCard() {
  const {
    status,
    canToggle,
    assurance,
    nextLevel,
    statusLoading,
    statusError,
    refreshStatus,
    startIncident,
    endIncident,
  } = useIncidentMode();
  const [dialog, setDialog] = useState<DialogName>(null);

  const closeDialog = () => setDialog(null);
  const needsVerification = nextLevel === 'aal2' || assurance === 'error';
  const stepUpHref = needsVerification ? '/mfa/verify' : '/mfa/setup';
  const stepUpCopy = needsVerification
    ? 'Verify with your authenticator to manage incidents.'
    : 'Set up two-step verification to manage incidents.';
  const stepUpLink = needsVerification ? 'Verify now' : 'Set up verification';

  return (
    <div data-testid="incident-mode-card">
      <OpsCard title="Incident mode" description="Bank-wide transfer control">
        {statusLoading && !status ? <CardSkeleton /> : null}
        {status ? (
          <>
            <div className={styles.statusRow}>
              <span
                className={`${styles.statusPill} ${status.active ? styles.active : styles.normal}`}
                data-testid="incident-mode-status"
              >
                {status.active ? 'Incident active' : 'Normal operation'}
              </span>
              {status.active ? (
                <span className={styles.meta}>
                  Started {formatDateTime(status.started_at)}
                </span>
              ) : null}
            </div>
            {status.active && status.reason_public ? (
              <p className={styles.publicNote}>{status.reason_public}</p>
            ) : null}
            <div className={styles.actions}>
              {status.active ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={!canToggle}
                  onClick={() => setDialog('end')}
                  data-testid="incident-end-button"
                >
                  End pause
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={!canToggle}
                  onClick={() => setDialog('start')}
                  data-testid="incident-start-button"
                >
                  Start pause
                </Button>
              )}
            </div>
            {statusError ? (
              <OpsError
                message="Incident status could not be loaded."
                onRetry={() => void refreshStatus()}
              />
            ) : null}
            {assurance !== 'verified' && assurance !== 'checking' ? (
              <p className={styles.accessNote}>
                {stepUpCopy} <a href={stepUpHref}>{stepUpLink}</a>
              </p>
            ) : null}
          </>
        ) : statusError ? (
          <OpsError
            message="Incident status could not be loaded."
            onRetry={() => void refreshStatus()}
          />
        ) : null}
      </OpsCard>

      <IncidentStartDialog
        isOpen={dialog === 'start'}
        onClose={closeDialog}
        onSubmit={async (params) => {
          await startIncident(params);
        }}
      />
      <IncidentEndDialog
        isOpen={dialog === 'end'}
        onClose={closeDialog}
        onSubmit={async (note) => {
          await endIncident(note);
        }}
      />
    </div>
  );
}
