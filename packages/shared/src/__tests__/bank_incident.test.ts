import type { SupabaseClient } from '@supabase/supabase-js';
import {
  adminEndIncident,
  adminStartIncident,
  BANK_INCIDENT_NOTIFICATIONS,
  getBankStatus,
  type BankStatus,
} from '../supabase/bankIncident';

const clientWithRpc = (rpc: jest.Mock) => ({ rpc }) as unknown as SupabaseClient;

describe('bank incident client', () => {
  it('uses the exact broadcast copy constants', () => {
    expect(BANK_INCIDENT_NOTIFICATIONS.paused).toEqual({
      type: 'bank_incident',
      title: 'Transfers are paused',
      body: "We've paused all transfers while we check a security issue. Your balance is safe and visible. Davao Bank will never ask you to move your money.",
    });
    expect(BANK_INCIDENT_NOTIFICATIONS.resolved.type).toBe('bank_incident_resolved');
    expect(BANK_INCIDENT_NOTIFICATIONS.resolved.title).toBe('Transfers are back on');
  });

  it('reads status through get_bank_status', async () => {
    const status: BankStatus = {
      active: true,
      started_at: '2026-12-02T00:00:00.000Z',
      reason_public: 'Scheduled security check',
    };
    const rpc = jest.fn(async () => ({ data: status, error: null }));
    const result = await getBankStatus(clientWithRpc(rpc));
    expect(rpc).toHaveBeenCalledWith('get_bank_status');
    expect(result).toEqual({ data: status, error: null });
  });

  it('starts an incident with named RPC parameters', async () => {
    const data = {
      active: true,
      started_at: null,
      reason_public: 'Check',
      notified_customers: 2,
    };
    const rpc = jest.fn(async () => ({ data, error: null }));
    const result = await adminStartIncident(clientWithRpc(rpc), {
      reasonPublic: 'Check',
      reasonInternal: 'Staff only',
    });
    expect(rpc).toHaveBeenCalledWith('admin_start_incident', {
      p_reason_public: 'Check',
      p_reason_internal: 'Staff only',
    });
    expect(result).toEqual({ data, error: null });
  });

  it('ends an incident with named RPC parameters', async () => {
    const data = {
      active: false,
      started_at: null,
      reason_public: null,
      notified_customers: 2,
    };
    const rpc = jest.fn(async () => ({ data, error: null }));
    const result = await adminEndIncident(clientWithRpc(rpc), 'Resolved');
    expect(rpc).toHaveBeenCalledWith('admin_end_incident', { p_note: 'Resolved' });
    expect(result).toEqual({ data, error: null });
  });

  it('maps BANK_PAUSED through the shared error sanitizer', async () => {
    const rpc = jest.fn(async () => ({ data: null, error: { message: 'BANK_PAUSED' } }));
    const result = await getBankStatus(clientWithRpc(rpc));
    expect(result).toEqual({
      data: null,
      error: 'Transfers are paused while we check a security issue. Your money is safe.',
    });
  });
});
