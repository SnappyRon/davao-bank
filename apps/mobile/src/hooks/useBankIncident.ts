import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getBankStatus, type BankStatus } from '@davao-bank/shared';
import { supabase } from '../lib/supabase';
import { useBantayRealtime, type BantayAlertEvent } from './useBantayRealtime';
import { isBankIncidentNotificationType } from '../utils/incidentCopy';

export interface BankIncidentState {
  active: boolean;
  startedAt: string | null;
  reasonPublic: string | null;
  /** Money screens wait for the first read before they touch accounts or RPCs. */
  loading: boolean;
  refresh: () => Promise<void>;
}

const INITIAL_STATE: Omit<BankIncidentState, 'refresh'> = {
  active: false,
  startedAt: null,
  reasonPublic: null,
  loading: true,
};

function toState(data: BankStatus | null): Omit<BankIncidentState, 'refresh'> {
  if (!data) return { ...INITIAL_STATE, loading: false };
  return {
    active: Boolean(data.active),
    startedAt: typeof data.started_at === 'string' ? data.started_at : null,
    reasonPublic: typeof data.reason_public === 'string' ? data.reason_public : null,
    loading: false,
  };
}

/**
 * Read-only view of the bank-wide pause. The status itself is a caller-scoped
 * `get_bank_status()` read; screens use `loading` and `active` to skip every
 * account read and money RPC while the pause is in effect. A focus refresh and
 * the caller's notification INSERT stream keep the banner current.
 */
export function useBankIncidentStatus(): BankIncidentState {
  const [state, setState] = useState(INITIAL_STATE);
  const [userId, setUserId] = useState<string | null>(null);
  const mounted = useRef(true);
  const channelToken = useId().replace(/:/g, '');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { data, error } = await getBankStatus(supabase);
      // An unavailable or failing RPC is treated as inactive: never show an
      // unverified incident notice (spec rule 4.1).
      if (mounted.current) setState(toState(error ? null : data));
    } catch {
      if (mounted.current) setState({ ...INITIAL_STATE, loading: false });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (typeof supabase.auth?.getUser !== 'function') return;
        const { data } = await supabase.auth.getUser();
        if (active) setUserId(data?.user?.id ?? null);
      } catch {
        if (active) setUserId(null);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // A duplicate read on mount is harmless; every focus must re-check the pause.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const handleRealtime = useCallback(() => {
    void refresh();
  }, [refresh]);

  const notificationOptions = useMemo(
    () => ({
      channelName: `bank-incident-notices-${channelToken}`,
      table: 'notifications' as const,
      shouldHandle: (event: BantayAlertEvent) =>
        isBankIncidentNotificationType(event.type),
    }),
    [channelToken]
  );

  useBantayRealtime(userId, handleRealtime, notificationOptions);

  return { ...state, refresh };
}
