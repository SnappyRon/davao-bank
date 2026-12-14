import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement('a', { href }, children),
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

interface FakeAssurance {
  data: { currentLevel: string; nextLevel?: string };
  error: unknown;
}

interface FakeBackend {
  assurance: FakeAssurance;
  status: unknown;
  statusError: unknown;
  startResult: unknown;
  endResult: unknown;
  startError: unknown;
  endError: unknown;
  startCalls: Array<Record<string, unknown>>;
  endCalls: Array<Record<string, unknown>>;
  rpc: jest.Mock;
}

const INACTIVE = {
  active: false,
  started_at: null,
  reason_public: null,
};
const ACTIVE = {
  active: true,
  started_at: '2026-11-26T02:00:00.000Z',
  reason_public: 'Staff are checking a security issue.',
};
const DEFAULT_PUBLIC_MESSAGE = 'Staff are reviewing a bank-wide issue.';
const REASON_LABEL = 'Reason for this bank-wide pause (audited)';
const START_DESCRIPTION =
  'Outgoing money will be paused for every customer. Balances will not change. Customers cannot lift this pause.';

const mockBackend: FakeBackend = {
  assurance: { data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null },
  status: INACTIVE,
  statusError: null,
  startResult: { ...ACTIVE, notified_customers: 2 },
  endResult: { ...INACTIVE, notified_customers: 2 },
  startError: null,
  endError: null,
  startCalls: [],
  endCalls: [],
  rpc: jest.fn(),
};

jest.mock('@/lib/supabase-browser', () => ({
  createAdminBrowserClient: () => ({
    rpc: (name: string, args?: Record<string, unknown>) => mockBackend.rpc(name, args),
    auth: {
      mfa: {
        getAuthenticatorAssuranceLevel: () => Promise.resolve(mockBackend.assurance),
      },
      signOut: jest.fn(),
    },
  }),
}));

import { AdminShell } from '../components/AdminShell';
import { IncidentModeCard } from '../components/incident/IncidentModeCard';
import {
  IncidentModeProvider,
  useIncidentMode,
} from '../components/incident/IncidentModeProvider';

function RefreshButton() {
  const { refreshStatus } = useIncidentMode();
  return (
    <button type="button" onClick={() => void refreshStatus()}>
      Refresh status
    </button>
  );
}

function renderCard(withRefresh = false) {
  return render(
    <IncidentModeProvider>
      <IncidentModeCard />
      {withRefresh ? <RefreshButton /> : null}
    </IncidentModeProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBackend.assurance = {
    data: { currentLevel: 'aal2', nextLevel: 'aal2' },
    error: null,
  };
  mockBackend.status = INACTIVE;
  mockBackend.statusError = null;
  mockBackend.startResult = { ...ACTIVE, notified_customers: 2 };
  mockBackend.endResult = { ...INACTIVE, notified_customers: 2 };
  mockBackend.startError = null;
  mockBackend.endError = null;
  mockBackend.startCalls = [];
  mockBackend.endCalls = [];
  mockBackend.rpc = jest.fn(async (name: string, args?: Record<string, unknown>) => {
    if (name === 'get_bank_status') {
      return mockBackend.statusError
        ? { data: null, error: mockBackend.statusError }
        : { data: mockBackend.status, error: null };
    }
    if (name === 'admin_start_incident') {
      mockBackend.startCalls.push(args || {});
      return { data: mockBackend.startResult, error: mockBackend.startError };
    }
    if (name === 'admin_end_incident') {
      mockBackend.endCalls.push(args || {});
      return { data: mockBackend.endResult, error: mockBackend.endError };
    }
    return { data: null, error: null };
  });
});

describe('admin incident mode switch', () => {
  it('starts a pause with a neutral editable public message and an exact PAUSE confirmation', async () => {
    renderCard();

    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-status')).toHaveTextContent(
        'Normal operation'
      )
    );
    const startButton = screen.getByTestId('incident-start-button');
    expect(startButton.className).toContain('destructive');
    expect(startButton).toBeEnabled();
    fireEvent.click(startButton);

    const dialog = screen.getByRole('dialog', {
      name: 'Start bank-wide safety pause',
    });
    expect(
      within(dialog).getByText('No money moves. No ledger entries are created.')
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Public message')).toHaveValue(
      DEFAULT_PUBLIC_MESSAGE
    );
    expect(
      (within(dialog).getByLabelText('Public message') as HTMLInputElement).value
    ).not.toContain('never ask you to move money');
    expect(within(dialog).getByLabelText(REASON_LABEL)).toBeInTheDocument();

    const confirm = within(dialog).getByTestId('incident-start-confirm');
    expect(confirm).toBeDisabled();

    fireEvent.change(within(dialog).getByTestId('incident-internal-reason'), {
      target: { value: 'Suspicious transfer pattern' },
    });
    fireEvent.change(within(dialog).getByTestId('incident-confirmation'), {
      target: { value: 'pause' },
    });
    expect(within(dialog).getByText('Type PAUSE exactly to confirm')).toBeInTheDocument();
    expect(confirm).toBeDisabled();

    fireEvent.change(within(dialog).getByTestId('incident-confirmation'), {
      target: { value: 'PAUSE' },
    });
    expect(
      within(dialog).queryByText('Type PAUSE exactly to confirm')
    ).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByTestId('incident-public-message'), {
      target: { value: 'Staff review in progress' },
    });
    expect(confirm).toBeEnabled();

    await act(async () => {
      fireEvent.click(confirm);
    });

    await waitFor(() =>
      expect(mockBackend.startCalls).toEqual([
        {
          p_reason_public: 'Staff review in progress',
          p_reason_internal: 'Suspicious transfer pattern',
        },
      ])
    );
    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-status')).toHaveTextContent(
        'Incident active'
      )
    );
    expect(screen.getByTestId('incident-mode-banner')).toHaveTextContent(
      'All outgoing transfers are paused'
    );
    expect(screen.getByTestId('incident-end-button')).toBeEnabled();
  });

  it('uses the shared ConfirmDialog modal behaviour', async () => {
    renderCard();
    fireEvent.click(await screen.findByTestId('incident-start-button'));

    const dialog = screen.getByRole('dialog', {
      name: 'Start bank-wide safety pause',
    });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const describedBy = dialog.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)).toHaveTextContent(
      START_DESCRIPTION
    );
    expect(document.activeElement).toBe(within(dialog).getByLabelText(REASON_LABEL));

    const publicInput = within(dialog).getByTestId('incident-public-message');
    within(dialog).getByRole('button', { name: 'Cancel' }).focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(publicInput);

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Start bank-wide safety pause' })
      ).not.toBeInTheDocument()
    );
  });

  it('sends an aal1 enrolled staff member to verification, not sign-in', async () => {
    mockBackend.assurance = {
      data: { currentLevel: 'aal1', nextLevel: 'aal2' },
      error: null,
    };
    renderCard();

    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-status')).toHaveTextContent(
        'Normal operation'
      )
    );
    expect(screen.getByTestId('incident-start-button')).toBeDisabled();
    expect(
      screen.getByText('Verify with your authenticator to manage incidents.')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Verify now' })).toHaveAttribute(
      'href',
      '/mfa/verify'
    );
    expect(mockBackend.startCalls).toHaveLength(0);
  });

  it('sends an aal1 staff member without enrollment to setup', async () => {
    mockBackend.assurance = {
      data: { currentLevel: 'aal1', nextLevel: 'aal1' },
      error: null,
    };
    renderCard();

    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-status')).toHaveTextContent(
        'Normal operation'
      )
    );
    expect(
      screen.getByText('Set up two-step verification to manage incidents.')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Set up verification' })).toHaveAttribute(
      'href',
      '/mfa/setup'
    );
  });

  it('shows the console banner and ends a pause with a primary action', async () => {
    mockBackend.status = ACTIVE;
    renderCard();

    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-banner')).toHaveTextContent(
        'All outgoing transfers are paused'
      )
    );
    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-status')).toHaveTextContent(
        'Incident active'
      )
    );
    const endButton = screen.getByTestId('incident-end-button');
    expect(endButton.className).toContain('primary');
    expect(endButton.className).not.toContain('destructive');
    expect(endButton).toBeEnabled();
    fireEvent.click(endButton);

    const dialog = screen.getByRole('dialog', {
      name: 'End bank-wide safety pause',
    });
    expect(within(dialog).getByLabelText(REASON_LABEL)).toBeInTheDocument();
    const confirm = within(dialog).getByTestId('incident-end-confirm');
    expect(confirm).toBeDisabled();

    fireEvent.change(within(dialog).getByTestId('incident-end-note'), {
      target: { value: 'Reviewed and closed' },
    });
    expect(confirm).toBeEnabled();

    await act(async () => {
      fireEvent.click(confirm);
    });

    await waitFor(() =>
      expect(mockBackend.endCalls).toEqual([{ p_note: 'Reviewed and closed' }])
    );
    await waitFor(() =>
      expect(screen.queryByTestId('incident-mode-banner')).not.toBeInTheDocument()
    );
    expect(screen.getByTestId('incident-mode-status')).toHaveTextContent(
      'Normal operation'
    );
  });

  it('renders the banner above every console page through AdminShell', async () => {
    mockBackend.status = ACTIVE;

    render(
      <AdminShell>
        <p>Console body</p>
      </AdminShell>
    );

    await waitFor(() => expect(screen.getByTestId('incident-mode-banner')).toBeVisible());
    expect(screen.getByText('Console body')).toBeInTheDocument();
  });

  it('preserves an active pause and shows an explicit warning when a status read fails', async () => {
    mockBackend.status = ACTIVE;
    renderCard(true);

    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-banner')).toHaveTextContent(
        'All outgoing transfers are paused'
      )
    );

    mockBackend.rpc = jest.fn(async (name: string) =>
      name === 'get_bank_status'
        ? { data: null, error: new Error('denied') }
        : { data: null, error: null }
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));
    });

    expect(screen.getByTestId('incident-mode-banner')).toBeVisible();
    expect(screen.getByTestId('incident-status-error-banner')).toHaveTextContent(
      'Incident status unavailable — verify before money operations'
    );
    expect(screen.getByTestId('incident-end-button')).toBeDisabled();

    mockBackend.rpc = jest.fn(async () => ({ data: INACTIVE, error: null }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    await waitFor(() =>
      expect(screen.queryByTestId('incident-mode-banner')).not.toBeInTheDocument()
    );
    expect(screen.queryByTestId('incident-status-error-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('incident-mode-status')).toHaveTextContent(
      'Normal operation'
    );
  });

  it('recovers from a status load error with Try again', async () => {
    mockBackend.statusError = new Error('denied');
    renderCard();

    await waitFor(() =>
      expect(screen.getByText('Incident status could not be loaded.')).toBeInTheDocument()
    );
    expect(screen.queryByTestId('incident-mode-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('incident-status-error-banner')).toBeInTheDocument();

    mockBackend.statusError = null;
    mockBackend.status = ACTIVE;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });

    await waitFor(() =>
      expect(screen.getByTestId('incident-mode-banner')).toHaveTextContent(
        'All outgoing transfers are paused'
      )
    );
    expect(screen.queryByTestId('incident-status-error-banner')).not.toBeInTheDocument();
  });
});
