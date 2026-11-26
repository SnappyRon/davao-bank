import React, { createContext, useContext, type ReactNode } from 'react';
import { useBankIncidentStatus, type BankIncidentState } from '../hooks/useBankIncident';

/** Default is inactive: screens rendered outside the app shell never make an RPC. */
export const BANK_INCIDENT_INACTIVE: BankIncidentState = {
  active: false,
  startedAt: null,
  reasonPublic: null,
  loading: false,
  refresh: async () => undefined,
};

const BankIncidentContext = createContext<BankIncidentState>(BANK_INCIDENT_INACTIVE);

export function BankIncidentProvider({ children }: { children: ReactNode }) {
  const state = useBankIncidentStatus();
  return (
    <BankIncidentContext.Provider value={state}>{children}</BankIncidentContext.Provider>
  );
}

export function useBankIncident(): BankIncidentState {
  return useContext(BankIncidentContext);
}
