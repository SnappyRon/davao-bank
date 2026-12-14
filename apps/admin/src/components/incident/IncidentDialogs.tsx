'use client';

import React, { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';

const LEDGER_EFFECT = 'No money moves. No ledger entries are created.';
const REASON_LABEL = 'Reason for this bank-wide pause (audited)';

// Staff-editable default from trust spec §2.5. The canonical customer notice
// with the anti-scam line is server-owned and is never prefilled into staff UI.
const DEFAULT_PUBLIC_MESSAGE = 'Staff are reviewing a bank-wide issue.';

export interface IncidentStartDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (params: { reasonPublic: string; reasonInternal: string }) => Promise<void>;
}

export function IncidentStartDialog({
  isOpen,
  onClose,
  onSubmit,
}: IncidentStartDialogProps) {
  const [publicMessage, setPublicMessage] = useState(DEFAULT_PUBLIC_MESSAGE);
  const [confirmation, setConfirmation] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setPublicMessage(DEFAULT_PUBLIC_MESSAGE);
    setConfirmation('');
  }, [isOpen]);

  const confirmationError =
    confirmation && confirmation !== 'PAUSE' ? 'Type PAUSE exactly to confirm' : null;
  const canSubmit = confirmation === 'PAUSE' && Boolean(publicMessage.trim());

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={async (reasonInternal) => {
        await onSubmit({
          reasonPublic: publicMessage.trim(),
          reasonInternal,
        });
      }}
      title="Start bank-wide safety pause"
      description="Outgoing money will be paused for every customer. Balances will not change. Customers cannot lift this pause."
      ledgerEffect={LEDGER_EFFECT}
      confirmText="Start pause"
      variant="destructive"
      requireReason
      reasonLabel={REASON_LABEL}
      reasonTestId="incident-internal-reason"
      confirmTestId="incident-start-confirm"
      confirmDisabled={!canSubmit}
      leadingFields={
        <Input
          label="Public message"
          helperText="Shown to customers when the pause starts."
          value={publicMessage}
          maxLength={500}
          data-testid="incident-public-message"
          onChange={(event) => setPublicMessage(event.target.value)}
        />
      }
      trailingFields={
        <Input
          label="Type PAUSE to confirm"
          helperText="Case-sensitive."
          error={confirmationError}
          value={confirmation}
          autoComplete="off"
          data-testid="incident-confirmation"
          onChange={(event) => setConfirmation(event.target.value)}
        />
      }
    />
  );
}

export interface IncidentEndDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (note: string) => Promise<void>;
}

export function IncidentEndDialog({ isOpen, onClose, onSubmit }: IncidentEndDialogProps) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onSubmit}
      title="End bank-wide safety pause"
      description="Outgoing money will be available again. This does not change any balance or transaction."
      ledgerEffect={LEDGER_EFFECT}
      confirmText="End pause"
      variant="info"
      requireReason
      reasonLabel={REASON_LABEL}
      reasonTestId="incident-end-note"
      confirmTestId="incident-end-confirm"
    />
  );
}
