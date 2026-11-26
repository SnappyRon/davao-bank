import type { SupabaseClient } from '@supabase/supabase-js';
import { toUserMessage } from '../utils/errors';

/** Public, caller-scoped incident status returned by `get_bank_status()`. */
export interface BankStatus {
  active: boolean;
  started_at: string | null;
  reason_public: string | null;
}

export interface BankIncidentToggleResult extends BankStatus {
  notified_customers: number;
}

/** Reads the singleton incident status for any signed-in user. */
export async function getBankStatus(
  client: SupabaseClient
): Promise<{ data: BankStatus | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('get_bank_status');
    if (error) return { data: null, error: toUserMessage(error, 'account') };
    return { data: data as BankStatus | null, error: null };
  } catch (err: unknown) {
    return { data: null, error: toUserMessage(err, 'account') };
  }
}

/** Starts the bank-wide pause. Staff client must have an aal2 session. */
export async function adminStartIncident(
  client: SupabaseClient,
  params: { reasonPublic: string; reasonInternal: string }
): Promise<{ data: BankIncidentToggleResult | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('admin_start_incident', {
      p_reason_public: params.reasonPublic,
      p_reason_internal: params.reasonInternal,
    });
    if (error) return { data: null, error: toUserMessage(error, 'account') };
    return { data: data as BankIncidentToggleResult | null, error: null };
  } catch (err: unknown) {
    return { data: null, error: toUserMessage(err, 'account') };
  }
}

/** Ends the bank-wide pause. Staff client must have an aal2 session. */
export async function adminEndIncident(
  client: SupabaseClient,
  note: string
): Promise<{ data: BankIncidentToggleResult | null; error: string | null }> {
  try {
    const { data, error } = await client.rpc('admin_end_incident', { p_note: note });
    if (error) return { data: null, error: toUserMessage(error, 'account') };
    return { data: data as BankIncidentToggleResult | null, error: null };
  } catch (err: unknown) {
    return { data: null, error: toUserMessage(err, 'account') };
  }
}
