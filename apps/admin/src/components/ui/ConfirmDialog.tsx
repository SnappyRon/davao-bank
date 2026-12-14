'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, AlertCircle, Info } from 'lucide-react';
import { toUserMessage } from '@davao-bank/shared';
import { Button } from './Button';
import { Input } from './Input';
import styles from './ConfirmDialog.module.css';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  title: string;
  description?: string;
  ledgerEffect?: string;
  confirmText?: string;
  variant?: 'destructive' | 'warning' | 'info';
  requireReason?: boolean;
  reasonPlaceholder?: string;
  /** Exact audited-reason label; defaults to the existing staff-console copy. */
  reasonLabel?: string;
  /** Extra inputs placed before/after the built-in audited reason field. */
  leadingFields?: React.ReactNode;
  trailingFields?: React.ReactNode;
  confirmDisabled?: boolean;
  confirmTestId?: string;
  reasonTestId?: string;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  ledgerEffect,
  confirmText = 'Confirm Action',
  variant = 'destructive',
  requireReason = true,
  reasonPlaceholder = 'Enter required mandatory justification...',
  reasonLabel = 'Mandatory Reason (Audited)',
  leadingFields,
  trailingFields,
  confirmDisabled = false,
  confirmTestId,
  reasonTestId,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError(null);
      setSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const titleId = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-title`;
  const descriptionId = description
    ? `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-description`
    : undefined;

  const reasonMissing = requireReason && !reason.trim();

  const handleConfirm = async () => {
    if (confirmDisabled || reasonMissing || submitting) return;
    if (requireReason && !reason.trim()) {
      setError('Please provide a mandatory audit reason.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err: unknown) {
      setError(toUserMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const getIcon = () => {
    switch (variant) {
      case 'destructive':
        return <AlertTriangle size={24} />;
      case 'warning':
        return <AlertCircle size={24} />;
      case 'info':
      default:
        return <Info size={24} />;
    }
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={styles.dialog}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <div className={`${styles.iconBox} ${styles[`icon-${variant}`]}`}>
            {getIcon()}
          </div>
          <div className={styles.titleBox}>
            <h3 id={titleId} className={styles.title}>
              {title}
            </h3>
            {description ? (
              <p id={descriptionId} className={styles.description}>
                {description}
              </p>
            ) : null}
          </div>
        </div>

        {ledgerEffect ? (
          <div className={styles.ledgerEffectBox}>
            <div className={styles.ledgerLabel}>LEDGER EFFECT</div>
            <div className={`${styles.ledgerText} tabular-nums`}>{ledgerEffect}</div>
          </div>
        ) : null}

        <div className={styles.formArea}>
          {leadingFields}
          {requireReason ? (
            <Input
              label={reasonLabel}
              placeholder={reasonPlaceholder}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              error={error}
              data-testid={reasonTestId}
              autoFocus
            />
          ) : error ? (
            <span className={styles.errorText}>{error}</span>
          ) : null}
          {trailingFields}
        </div>

        <div className={styles.footer}>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant={variant === 'destructive' ? 'destructive' : 'primary'}
            onClick={handleConfirm}
            loading={submitting}
            disabled={confirmDisabled || reasonMissing}
            data-testid={confirmTestId}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </div>
  );
}
