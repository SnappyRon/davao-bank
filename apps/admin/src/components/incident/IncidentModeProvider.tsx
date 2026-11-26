'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  adminEndIncident,
  adminStartIncident,
  getBankStatus,
  type BankIncidentToggleResult,
  type BankStatus,
} from '@davao-bank/shared';
import { createAdminBrowserClient } from '@/lib/supabase-browser';
import styles from './IncidentMode.module.css';

export type IncidentAssurance = 'checking' | 'verified' | 'denied' | 'error';

export interface IncidentModeContextValue {
  status: BankStatus | null;
  canToggle: boolean;
  assurance: IncidentAssurance;
  nextLevel: string | null;
  statusLoading: boolean;
  statusError: string | null;
  refreshStatus: () => Promise<void>;
  startIncident: (params: {
    reasonPublic: string;
    reasonInternal: string;
  }) => Promise<BankIncidentToggleResult>;
  endIncident: (note: string) => Promise<BankIncidentToggleResult>;
}

const IncidentModeContext = createContext<IncidentModeContextValue | null>(null);

export function useIncidentMode(): IncidentModeContextValue {
  const value = useContext(IncidentModeContext);
  if (!value) {
    throw new Error('useIncidentMode must be used inside IncidentModeProvider');
  }
  return value;
}

export function IncidentModeProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createAdminBrowserClient(), []);
  const [status, setStatus] = useState<BankStatus | null>(null);
  const [assurance, setAssurance] = useState<IncidentAssurance>('checking');
  const [nextLevel, setNextLevel] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  const checkAssurance = useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      setNextLevel(!error ? (data?.nextLevel ?? null) : null);
      setAssurance(!error && data?.currentLevel === 'aal2' ? 'verified' : 'denied');
    } catch {
      setNextLevel(null);
      setAssurance('error');
    }
  }, [supabase]);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    const { data, error } = await getBankStatus(supabase);
    setStatusError(error);
    // A failed read says nothing about the incident state. Keep the last known
    // status so an active pause never disappears behind a transient error.
    if (!error && data) setStatus(data);
    setStatusLoading(false);
  }, [supabase]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.all([checkAssurance(), refreshStatus()]);
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [checkAssurance, refreshStatus]);

  const startIncident = useCallback(
    async (params: { reasonPublic: string; reasonInternal: string }) => {
      const { data, error } = await adminStartIncident(supabase, params);
      if (error || !data) throw new Error(error || 'Incident mode could not be started.');
      setStatus(data);
      setStatusError(null);
      return data;
    },
    [supabase]
  );

  const endIncident = useCallback(
    async (note: string) => {
      const { data, error } = await adminEndIncident(supabase, note);
      if (error || !data) throw new Error(error || 'Incident mode could not be ended.');
      setStatus(data);
      setStatusError(null);
      return data;
    },
    [supabase]
  );

  const value = useMemo<IncidentModeContextValue>(
    () => ({
      status,
      canToggle: assurance === 'verified' && !statusError && !statusLoading,
      assurance,
      nextLevel,
      statusLoading,
      statusError,
      refreshStatus,
      startIncident,
      endIncident,
    }),
    [
      assurance,
      endIncident,
      nextLevel,
      refreshStatus,
      startIncident,
      status,
      statusError,
      statusLoading,
    ]
  );

  return (
    <IncidentModeContext.Provider value={value}>
      {status?.active ? (
        <div
          className={styles.banner}
          role="alert"
          aria-live="polite"
          data-testid="incident-mode-banner"
        >
          All outgoing transfers are paused
        </div>
      ) : null}
      {statusError ? (
        <div
          className={`${styles.banner} ${styles.statusErrorBanner}`}
          role="alert"
          aria-live="polite"
          data-testid="incident-status-error-banner"
        >
          Incident status unavailable — verify before money operations
        </div>
      ) : null}
      {children}
    </IncidentModeContext.Provider>
  );
}
