import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
    useIsFocused: () => true,
    usePreventRemove: jest.fn(),
  };
});

jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockRpc = jest.fn();
const mockListFactors = jest.fn();
const mockInvoke = jest.fn();
jest.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (fn: string, params?: unknown) => mockRpc(fn, params),
    functions: {
      invoke: (fn: string, options?: unknown) => mockInvoke(fn, options),
    },
    auth: {
      mfa: { listFactors: () => mockListFactors() },
    },
  },
}));

const mockConfirmBiometricPayment = jest.fn();
let mockHideBalance = false;
jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    hideBalance: mockHideBalance,
    confirmBiometricPayment: mockConfirmBiometricPayment,
  }),
}));

const mockPromptTotp = jest.fn();
jest.mock('../context/PasswordPromptContext', () => ({
  ...jest.requireActual('../context/PasswordPromptContext'),
  useTotpPrompt: () => mockPromptTotp,
}));

jest.mock('../context/AppLockContext', () => ({
  useAppLock: () => ({ enabled: true, setEnabled: jest.fn() }),
}));

const mockToastShow = jest.fn();
jest.mock('../components/Toast', () => ({
  ...jest.requireActual('../components/Toast'),
  useToast: () => ({ show: mockToastShow, dismiss: jest.fn() }),
}));

jest.mock('../components/StepUpSetupLink', () => ({ StepUpSetupLink: () => null }));

import { BantaySecurityScreen } from '../screens/BantaySecurityScreen';

declare const global: { IS_REACT_ACT_ENVIRONMENT?: boolean };
global.IS_REACT_ACT_ENVIRONMENT = true;

const DEFAULT_SETTINGS = {
  daily_transfer_limit_centavos: 5_000_000, // ₱50,000.00
  spent_today_centavos: 500_000, // ₱5,000.00
  remaining_today_centavos: 4_500_000, // ₱45,000.00
};

describe('BantaySecurityScreen', () => {
  const NOW = new Date('2026-11-26T20:00:00Z');

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    jest.clearAllMocks();
    mockHideBalance = false;
    mockInvoke.mockResolvedValue({ data: {}, error: null });
    mockConfirmBiometricPayment.mockResolvedValue({ success: true });
    mockPromptTotp.mockResolvedValue({ success: true });
    mockListFactors.mockResolvedValue({
      data: { totp: [{ id: 'f-1', status: 'verified' }] },
      error: null,
    });
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_security_timeline') {
        return Promise.resolve({ data: [], error: null });
      }
      return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows loading skeleton while security settings are loading', async () => {
    let resolveRpc!: (val: unknown) => void;
    mockRpc.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRpc = resolve;
      })
    );

    await render(<BantaySecurityScreen />);
    expect(screen.getByTestId('bantay-loading')).toBeTruthy();

    await act(async () => {
      resolveRpc({ data: DEFAULT_SETTINGS, error: null });
    });
    expect(await screen.findByText('₱50,000.00')).toBeTruthy();
  });

  it('shows empty state when settings return null and retries on Try again', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: null });
    await render(<BantaySecurityScreen />);
    expect(await screen.findByText('No security settings')).toBeTruthy();

    mockRpc.mockResolvedValueOnce({ data: DEFAULT_SETTINGS, error: null });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('₱50,000.00')).toBeTruthy();
  });

  it('shows error state and recovers on Try again', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'network request failed' },
    });

    await render(<BantaySecurityScreen />);
    expect(await screen.findByText('Security settings unavailable')).toBeTruthy();
    expect(screen.queryByText('₱0.00')).toBeNull();

    mockRpc.mockResolvedValueOnce({ data: DEFAULT_SETTINGS, error: null });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('₱50,000.00')).toBeTruthy();
    expect(screen.getByText('₱5,000.00')).toBeTruthy();
    expect(screen.getByText('₱45,000.00')).toBeTruthy();
  });

  it('masks daily limit, spent today and remaining today when hideBalance is true', async () => {
    mockHideBalance = true;
    await render(<BantaySecurityScreen />);
    await screen.findByText('Daily transfer limit');
    expect(screen.getAllByText('₱••••••')).toHaveLength(3);
    expect(screen.queryByText('₱50,000.00')).toBeNull();
    expect(screen.queryByText('₱5,000.00')).toBeNull();
    expect(screen.queryByText('₱45,000.00')).toBeNull();
  });

  it('navigates to TwoStepSetup, ChangePassword and back for App lock', async () => {
    await render(<BantaySecurityScreen />);
    await screen.findByText('₱50,000.00');

    await fireEvent.press(screen.getByRole('button', { name: /Two-step verification/ }));
    expect(mockNavigate).toHaveBeenCalledWith('TwoStepSetup');

    await fireEvent.press(screen.getByRole('button', { name: 'Change password' }));
    expect(mockNavigate).toHaveBeenCalledWith('ChangePassword');

    await fireEvent.press(screen.getByRole('button', { name: /App lock/ }));
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('links to the How Bantay protects you guide', async () => {
    await render(<BantaySecurityScreen />);
    await screen.findByText('₱50,000.00');

    const entry = screen.getByRole('button', {
      name: 'How Bantay protects you, A short guide to the checks Bantay uses.',
    });
    expect(entry).toBeTruthy();
    await fireEvent.press(entry);
    expect(mockNavigate).toHaveBeenCalledWith('BantayProtect');
  });

  it('offers Ask Bantay in the hero and under the timeline', async () => {
    await render(<BantaySecurityScreen />);
    await screen.findByText('₱50,000.00');

    expect(screen.getByRole('button', { name: 'Ask Bantay' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Ask Bantay, Questions about your security' })
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ask Bantay' }));
    expect(mockNavigate).toHaveBeenCalledWith('BantayChat');
  });

  it('validates limit range and enforces step-up order before calling set_daily_limit', async () => {
    const callOrder: string[] = [];
    mockConfirmBiometricPayment.mockImplementation(async () => {
      callOrder.push('confirmBiometricPayment');
      return { success: true };
    });
    mockRpc.mockImplementation(async (fn: string) => {
      callOrder.push(`rpc:${fn}`);
      if (fn === 'get_security_settings') {
        return { data: DEFAULT_SETTINGS, error: null };
      }
      if (fn === 'set_daily_limit') {
        return {
          data: {
            daily_transfer_limit_centavos: 2_500_000,
            spent_today_centavos: 500_000,
            remaining_today_centavos: 2_000_000,
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });

    await render(<BantaySecurityScreen />);
    await screen.findByText('₱50,000.00');

    await fireEvent.press(screen.getByRole('button', { name: 'Change daily limit' }));

    // Out-of-range validation
    await fireEvent.changeText(screen.getByPlaceholderText('0.00'), '500');
    await fireEvent.press(screen.getByRole('button', { name: 'Save limit' }));
    expect(
      screen.getByText('Enter a limit between ₱1,000.00 and ₱500,000.00.')
    ).toBeTruthy();
    expect(mockConfirmBiometricPayment).not.toHaveBeenCalled();

    // Cancelled step-up aborts without calling set_daily_limit
    mockConfirmBiometricPayment.mockResolvedValueOnce({
      success: false,
      cancelled: true,
    });
    await fireEvent.changeText(screen.getByPlaceholderText('0.00'), '25000');
    await fireEvent.press(screen.getByRole('button', { name: 'Save limit' }));
    expect(
      await screen.findByText('Not authorized. Daily limit was not changed.')
    ).toBeTruthy();
    expect(mockRpc).not.toHaveBeenCalledWith('set_daily_limit', expect.anything());

    // Valid save enforces confirmBiometricPayment -> set_daily_limit order
    callOrder.length = 0;
    await fireEvent.press(screen.getByRole('button', { name: 'Save limit' }));
    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('set_daily_limit', {
        p_limit_centavos: 2_500_000,
      })
    );
    expect(callOrder).toEqual(['confirmBiometricPayment', 'rpc:set_daily_limit']);
    expect(mockToastShow).toHaveBeenCalledWith('Daily limit updated');
    expect(await screen.findByText('₱25,000.00')).toBeTruthy();
    expect(screen.getByText('₱20,000.00')).toBeTruthy();
  });

  it('retries set_daily_limit with TOTP prompt when server returns STEP_UP_REQUIRED', async () => {
    let limitCallCount = 0;
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_security_settings') {
        return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
      }
      if (fn === 'get_security_timeline') {
        return Promise.resolve({ data: [], error: null });
      }
      if (fn === 'set_daily_limit') {
        limitCallCount++;
        if (limitCallCount === 1) {
          return Promise.resolve({ data: null, error: { message: 'STEP_UP_REQUIRED' } });
        }
        return Promise.resolve({
          data: {
            daily_transfer_limit_centavos: 10_000_000,
            spent_today_centavos: 500_000,
            remaining_today_centavos: 9_500_000,
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    await render(<BantaySecurityScreen />);
    await screen.findByText('₱50,000.00');

    await fireEvent.press(screen.getByRole('button', { name: 'Change daily limit' }));
    await fireEvent.changeText(screen.getByPlaceholderText('0.00'), '100000');
    await fireEvent.press(screen.getByRole('button', { name: 'Save limit' }));

    await waitFor(() => expect(mockPromptTotp).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('₱100,000.00')).toBeTruthy();
  });

  describe('Status card & Lock / Unlock flow (§1.1)', () => {
    it('shows Protected status and allows locking account with confirmation', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_security_settings') {
          return Promise.resolve({
            data: { ...DEFAULT_SETTINGS, locked: false },
            error: null,
          });
        }
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [], error: null });
        }
        if (fn === 'lock_my_account') {
          return Promise.resolve({ data: { success: true }, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Protected')).toBeTruthy();
      expect(screen.getByText('Bantay is watching your account')).toBeTruthy();
      expect(
        screen.getAllByText('Outgoing transfers and bills are checked').length
      ).toBeGreaterThanOrEqual(1);

      // Press "Lock my account"
      await fireEvent.press(screen.getByRole('button', { name: 'Lock my account' }));
      // Confirm sheet appears with title "Lock account"
      expect(screen.getAllByText('Lock account').length).toBeGreaterThanOrEqual(1);
      expect(
        screen.getByText(/Locked accounts can’t send or receive money/)
      ).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Lock account' }));

      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('lock_my_account', undefined)
      );
    });

    it('shows Locked status and requests unlock', async () => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_security_settings') {
          return Promise.resolve({
            data: { ...DEFAULT_SETTINGS, locked: true, unlock_after: null },
            error: null,
          });
        }
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [], error: null });
        }
        if (fn === 'request_unlock') {
          return Promise.resolve({
            data: {
              ...DEFAULT_SETTINGS,
              locked: true,
              unlock_after: new Date(Date.now() + 3600000).toISOString(),
            },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Account locked')).toBeTruthy();
      expect(screen.getByText('Bantay is guarding your locked account')).toBeTruthy();
      expect(
        screen.getAllByText('Locked for outgoing money').length
      ).toBeGreaterThanOrEqual(1);

      const requestUnlockBtn = screen.getByRole('button', { name: 'Request unlock' });
      await fireEvent.press(requestUnlockBtn);

      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('request_unlock', undefined)
      );
    });

    it('shows countdown when unlock_after is in future', async () => {
      const futureDate = new Date(Date.now() + 1800000).toISOString(); // 30 mins
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_security_settings') {
          return Promise.resolve({
            data: { ...DEFAULT_SETTINGS, locked: true, unlock_after: futureDate },
            error: null,
          });
        }
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [], error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Account locked')).toBeTruthy();
      expect(screen.getAllByText(/You can unlock at/).length).toBeGreaterThanOrEqual(1);
      const unlockBtn = screen.getByRole('button', { name: 'Unlock account' });
      expect(unlockBtn.props.accessibilityState?.disabled).toBe(true);
    });

    it('shows ready status and completes unlock when unlock_after is past', async () => {
      const pastDate = new Date(Date.now() - 60000).toISOString(); // 1 min ago
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_security_settings') {
          return Promise.resolve({
            data: { ...DEFAULT_SETTINGS, locked: true, unlock_after: pastDate },
            error: null,
          });
        }
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [], error: null });
        }
        if (fn === 'complete_unlock') {
          return Promise.resolve({
            data: { ...DEFAULT_SETTINGS, locked: false, unlock_after: null },
            error: null,
          });
        }
        return Promise.resolve({ data: null, error: null });
      });

      await render(<BantaySecurityScreen />);
      expect(
        screen.getAllByText('Unlock request is ready').length
      ).toBeGreaterThanOrEqual(1);
      const unlockBtn = screen.getByRole('button', { name: 'Unlock account' });
      expect(unlockBtn.props.accessibilityState?.disabled).toBe(false);

      await fireEvent.press(unlockBtn);
      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('complete_unlock', undefined)
      );
    });
  });

  describe('Security timeline & Event handling (§1.3)', () => {
    const mockEvents = [
      {
        id: 'evt-1',
        kind: 'new_device',
        severity: 'high',
        status: 'open',
        explanation: 'Signed in from an unrecognized Android device in Davao City.',
        facts: { device: 'Android', city: 'Davao City' },
        created_at: new Date().toISOString(),
      },
      {
        id: 'evt-2',
        kind: 'risky_payment_challenged',
        severity: 'medium',
        status: 'open',
        explanation: null, // template fallback test
        facts: { amount_band: '5000_10000', payee_suffix: '1234' },
        created_at: new Date().toISOString(),
      },
    ];

    const setTimeline = (data: unknown) => {
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data, error: null });
        }
        return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
      });
    };

    const makeEvent = (
      id: string,
      createdAt: string,
      overrides: Record<string, unknown> = {}
    ) => ({
      id,
      kind: 'new_device',
      severity: 'high',
      score: 10,
      facts: null,
      explanation: null,
      explanation_source: null,
      status: 'open',
      related_transaction_id: null,
      created_at: createdAt,
      ...overrides,
    });

    const expandRow = async (name: RegExp | string) => {
      await fireEvent.press(screen.getByRole('button', { name }));
    };

    it('keeps rows compact until tapped, then shows the full explanation', async () => {
      setTimeline(mockEvents);

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Security timeline')).toBeTruthy();
      expect(screen.getByText('New device sign-in')).toBeTruthy();
      expect(screen.queryByTestId('bantay-timeline-detail')).toBeNull();

      await expandRow(/New device sign-in, 1 event/);
      expect(screen.getAllByTestId('bantay-timeline-detail')).toHaveLength(1);
      expect(
        screen.getByText('Signed in from an unrecognized Android device in Davao City.')
      ).toBeTruthy();

      await expandRow(/Payment review required, 1 event/);
      expect(screen.getAllByTestId('bantay-timeline-detail')).toHaveLength(1);
      expect(
        screen.getByText(/A payment to •• 1234 needed extra confirmation/)
      ).toBeTruthy();
      expect(
        screen.getByRole('button', {
          name: /New device sign-in, 1 event, Action needed, Expand/,
        })
      ).toBeTruthy();
    });

    it('groups consecutive same-kind events within a day and labels the count', async () => {
      setTimeline(
        Array.from({ length: 8 }, (_, i) =>
          makeEvent(`group-${i}`, new Date(2026, 10, 26, 18 - i, 0, 0).toISOString(), {
            kind: 'mfa_changed',
            explanation: `Change ${i}`,
          })
        )
      );

      await render(<BantaySecurityScreen />);
      const title = await screen.findByText('Two-step verification updated ×8');
      expect(title).toBeTruthy();
      expect(screen.getAllByTestId('bantay-timeline-row')).toHaveLength(1);
      expect(
        screen.getByRole('button', {
          name: /Two-step verification updated ×8, 8 events/,
        })
      ).toBeTruthy();

      await expandRow(/Two-step verification updated ×8, 8 events/);
      expect(screen.getByText('Latest of 8 events')).toBeTruthy();
      expect(screen.getByText('Change 0')).toBeTruthy();
    });

    it('caps the center at five rows and links to the full activity screen', async () => {
      const kinds = [
        'new_device',
        'mfa_changed',
        'risky_payment_challenged',
        'password_changed',
        'limit_changed',
        'account_locked',
      ];
      setTimeline(
        kinds.map((kind, index) =>
          makeEvent(`cap-${index}`, `2026-11-26T1${index}:00:00.000Z`, { kind })
        )
      );

      await render(<BantaySecurityScreen />);
      expect(await screen.findAllByTestId('bantay-timeline-row')).toHaveLength(5);
      await fireEvent.press(screen.getByRole('button', { name: 'See all activity' }));
      expect(mockNavigate).toHaveBeenCalledWith('SecurityActivity');
    });

    it('keeps Earlier collapsed until its header is pressed', async () => {
      setTimeline([
        makeEvent('earlier-1', '2026-11-26T10:00:00.000Z', {
          status: 'confirmed_me',
        }),
      ]);

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Security timeline')).toBeTruthy();
      expect(
        screen.getByRole('button', { name: /Earlier, 1 events, Expand/ })
      ).toBeTruthy();
      expect(screen.queryAllByTestId('bantay-timeline-row')).toHaveLength(0);

      await expandRow(/Earlier, 1 events, Expand/);
      expect(screen.getAllByTestId('bantay-timeline-row')).toHaveLength(1);
      expect(
        screen.getByRole('button', { name: /Earlier, 1 events, Collapse/ })
      ).toBeTruthy();
    });

    it('renders both timeline actions stacked and pressable, and hides them on confirmed rows', async () => {
      setTimeline([
        makeEvent('evt-open', '2026-11-26T10:00:00.000Z', {
          kind: 'mfa_changed',
          explanation: 'Review this change.',
        }),
        makeEvent('evt-confirmed', '2026-11-26T09:00:00.000Z', {
          kind: 'password_changed',
          status: 'confirmed_me',
          explanation: 'Already confirmed.',
        }),
      ]);

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Two-step verification updated')).toBeTruthy();
      expect(screen.queryAllByTestId('bantay-event-actions')).toHaveLength(0);

      await expandRow(/Two-step verification updated, 1 event/);
      const actionGroups = screen.getAllByTestId('bantay-event-actions');
      expect(actionGroups).toHaveLength(1);
      expect(actionGroups[0]).toHaveStyle({ flexDirection: 'column', gap: 12 });

      const confirmBtn = screen.getByRole('button', {
        name: 'This was me, Two-step verification updated',
      });
      const lockBtn = screen.getByRole('button', {
        name: 'Not me — lock account, Two-step verification updated',
      });
      expect(confirmBtn).toBeTruthy();
      expect(lockBtn).toBeTruthy();
      expect(
        screen.queryByRole('button', { name: 'This was me, Password changed' })
      ).toBeNull();

      await fireEvent.press(lockBtn);
      expect(screen.getByText('Report suspicious activity')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

      await fireEvent.press(confirmBtn);
      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('mark_event', {
          p_event_id: 'evt-open',
          p_status: 'confirmed_me',
        })
      );
    });

    it('requests Bantay AI once per unexplained event and never for explained events', async () => {
      setTimeline([
        makeEvent('ai-1', '2026-11-26T10:00:00.000Z'),
        makeEvent('ai-2', '2026-11-25T09:00:00.000Z'),
        makeEvent('ai-3', '2026-11-24T08:00:00.000Z', {
          explanation: 'Already explained on the server.',
          explanation_source: 'template',
        }),
      ]);
      mockInvoke.mockResolvedValue({
        data: { explanation: 'AI line', explanation_source: 'ai' },
        error: null,
      });

      await render(<BantaySecurityScreen />);
      await screen.findByText('Security timeline');

      await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(2));
      expect(mockInvoke).toHaveBeenCalledWith('bantay-explain', {
        body: { event_id: 'ai-1' },
      });
      expect(mockInvoke).toHaveBeenCalledWith('bantay-explain', {
        body: { event_id: 'ai-2' },
      });
      expect(mockInvoke).not.toHaveBeenCalledWith('bantay-explain', {
        body: { event_id: 'ai-3' },
      });

      const rows = screen.getAllByRole('button', {
        name: /New device sign-in, 1 event/,
      });
      await fireEvent.press(rows[0]);
      expect(screen.getByText('Explained by Bantay AI')).toBeTruthy();
      // collapse first, then expand second (fresh query avoids stale node)
      await fireEvent.press(
        screen.getByRole('button', {
          name: /New device sign-in, 1 event, Action needed, Collapse/,
        })
      );
      const collapsedRows = screen.getAllByRole('button', {
        name: /New device sign-in, 1 event, Action needed, Expand/,
      });
      await fireEvent.press(collapsedRows[0]);
      expect(screen.getAllByText('Explained by Bantay AI')).toHaveLength(1);
      expect(mockInvoke).toHaveBeenCalledTimes(2);
    });

    it('shows the AI label only inside the expanded row, with no repeated disclaimer', async () => {
      setTimeline([makeEvent('ai-4', '2026-11-26T10:00:00.000Z')]);
      mockInvoke.mockResolvedValue({
        data: {
          explanation: 'AI explanation for this sign-in.',
          explanation_source: 'ai',
        },
        error: null,
      });

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('New device sign-in')).toBeTruthy();
      expect(
        screen.queryByText("Bantay AI can make mistakes. It can't move money.")
      ).toBeNull();
      expect(screen.queryByText('Explained by Bantay AI')).toBeNull();

      await expandRow(/New device sign-in, 1 event/);
      expect(await screen.findByText('AI explanation for this sign-in.')).toBeTruthy();
      expect(screen.getByText('Explained by Bantay AI')).toBeTruthy();
    });

    it('keeps the template explanation and label when the AI call fails', async () => {
      setTimeline([
        makeEvent('ai-5', '2026-11-26T10:00:00.000Z', {
          kind: 'risky_payment_challenged',
          facts: { amount_band: '5000_10000', payee_suffix: '1234' },
        }),
      ]);
      mockInvoke.mockRejectedValue(new Error('edge function down'));

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Payment review required')).toBeTruthy();
      await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));

      await expandRow(/Payment review required, 1 event/);
      expect(
        screen.getByText(/A payment to •• 1234 needed extra confirmation/)
      ).toBeTruthy();
      expect(screen.getByText('Bantay')).toBeTruthy();
      expect(screen.queryByText('Explained by Bantay AI')).toBeNull();
    });

    it('requests at most the five newest unexplained events', async () => {
      setTimeline(
        Array.from({ length: 7 }, (_, i) =>
          makeEvent(
            `ai-new-${i}`,
            new Date(Date.UTC(2026, 10, 26, 10 - i, 0, 0)).toISOString()
          )
        )
      );

      await render(<BantaySecurityScreen />);
      await screen.findByText('Security timeline');
      await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(5));
      for (let i = 0; i < 5; i++) {
        expect(mockInvoke).toHaveBeenCalledWith('bantay-explain', {
          body: { event_id: `ai-new-${i}` },
        });
      }
      expect(mockInvoke).not.toHaveBeenCalledWith('bantay-explain', {
        body: { event_id: 'ai-new-5' },
      });
      expect(mockInvoke).not.toHaveBeenCalledWith('bantay-explain', {
        body: { event_id: 'ai-new-6' },
      });
    });

    it('marks event as confirmed with "This was me"', async () => {
      mockRpc.mockImplementation((fn: string, params?: any) => {
        if (fn === 'get_security_settings') {
          return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
        }
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [mockEvents[0]], error: null });
        }
        if (fn === 'mark_event') {
          expect(params).toEqual({
            p_event_id: 'evt-1',
            p_status: 'confirmed_me',
          });
          return Promise.resolve({ data: { success: true }, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      await render(<BantaySecurityScreen />);
      await expandRow(/New device sign-in, 1 event/);

      await fireEvent.press(
        screen.getByRole('button', { name: 'This was me, New device sign-in' })
      );

      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('mark_event', {
          p_event_id: 'evt-1',
          p_status: 'confirmed_me',
        })
      );
      expect(mockToastShow).toHaveBeenCalledWith('Confirmed as you');
    });

    it('marks event as not me and locks account', async () => {
      mockRpc.mockImplementation((fn: string, params?: any) => {
        if (fn === 'get_security_settings') {
          return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
        }
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [mockEvents[0]], error: null });
        }
        if (fn === 'mark_event') {
          expect(params).toEqual({
            p_event_id: 'evt-1',
            p_status: 'reported_not_me',
          });
          return Promise.resolve({ data: { success: true }, error: null });
        }
        return Promise.resolve({ data: null, error: null });
      });

      await render(<BantaySecurityScreen />);
      await expandRow(/New device sign-in, 1 event/);

      await fireEvent.press(
        screen.getByRole('button', {
          name: 'Not me — lock account, New device sign-in',
        })
      );

      // Confirm sheet appears
      expect(screen.getByText('Report suspicious activity')).toBeTruthy();
      await fireEvent.press(screen.getByRole('button', { name: 'Report & lock' }));

      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('mark_event', {
          p_event_id: 'evt-1',
          p_status: 'reported_not_me',
        })
      );
      expect(mockToastShow).toHaveBeenCalledWith('Reported activity');
    });

    const timelineLoadCount = () =>
      mockRpc.mock.calls.filter(([fn]) => fn === 'get_security_timeline').length;

    const confirmMarkAll = async () => {
      await fireEvent.press(screen.getByTestId('mark-all-reviewed'));
      expect(screen.getByText('Mark all as reviewed?')).toBeTruthy();
      await fireEvent.press(
        screen.getAllByRole('button', { name: 'Mark as reviewed' })[0]
      );
    };

    it('marks every attention event as reviewed with one reload and one toast', async () => {
      setTimeline([mockEvents[0], mockEvents[1]]);
      mockRpc.mockImplementation((fn: string) => {
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [mockEvents[0], mockEvents[1]], error: null });
        }
        if (fn === 'mark_event') {
          return Promise.resolve({ data: { success: true }, error: null });
        }
        return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
      });

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Security timeline')).toBeTruthy();
      const loadsBefore = timelineLoadCount();

      await confirmMarkAll();

      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('mark_event', {
          p_event_id: 'evt-1',
          p_status: 'confirmed_me',
        })
      );
      await waitFor(() =>
        expect(mockRpc).toHaveBeenCalledWith('mark_event', {
          p_event_id: 'evt-2',
          p_status: 'confirmed_me',
        })
      );
      await waitFor(() =>
        expect(mockToastShow).toHaveBeenCalledWith('Marked 2 as reviewed.')
      );
      expect(mockToastShow).toHaveBeenCalledTimes(1);
      expect(timelineLoadCount()).toBe(loadsBefore + 1);
    });

    it('aggregates partial failures into one toast and one reload', async () => {
      setTimeline([mockEvents[0], mockEvents[1]]);
      mockRpc.mockImplementation((fn: string, params?: { p_event_id?: string }) => {
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [mockEvents[0], mockEvents[1]], error: null });
        }
        if (fn === 'mark_event') {
          return params?.p_event_id === 'evt-1'
            ? Promise.resolve({ data: null, error: { message: 'database detail' } })
            : Promise.resolve({ data: { success: true }, error: null });
        }
        return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
      });

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Security timeline')).toBeTruthy();
      const loadsBefore = timelineLoadCount();

      await confirmMarkAll();

      await waitFor(() =>
        expect(mockToastShow).toHaveBeenCalledWith(
          'Marked 1 as reviewed. 1 could not be marked.'
        )
      );
      expect(mockToastShow).toHaveBeenCalledTimes(1);
      expect(timelineLoadCount()).toBe(loadsBefore + 1);
      expect(mockToastShow).not.toHaveBeenCalledWith('Confirmed as you');
    });

    it('shows one busy state until all sequential calls finish', async () => {
      setTimeline([mockEvents[0], mockEvents[1]]);
      let resolveFirst!: (value: unknown) => void;
      const firstMark = new Promise((resolve) => {
        resolveFirst = resolve;
      });
      mockRpc.mockImplementation((fn: string, params?: { p_event_id?: string }) => {
        if (fn === 'get_security_timeline') {
          return Promise.resolve({ data: [mockEvents[0], mockEvents[1]], error: null });
        }
        if (fn === 'mark_event') {
          return params?.p_event_id === 'evt-1'
            ? firstMark
            : Promise.resolve({ data: { success: true }, error: null });
        }
        return Promise.resolve({ data: DEFAULT_SETTINGS, error: null });
      });

      await render(<BantaySecurityScreen />);
      expect(await screen.findByText('Security timeline')).toBeTruthy();
      await confirmMarkAll();

      await waitFor(() =>
        expect(
          screen.getByTestId('mark-all-reviewed').props.accessibilityState.busy
        ).toBe(true)
      );
      expect(screen.getByTestId('mark-all-reviewed').props.accessibilityLabel).toBe(
        'Marking as reviewed'
      );
      expect(mockToastShow).not.toHaveBeenCalled();

      await act(async () => {
        resolveFirst({ data: { success: true }, error: null });
      });

      await waitFor(() =>
        expect(mockToastShow).toHaveBeenCalledWith('Marked 2 as reviewed.')
      );
      expect(screen.getByTestId('mark-all-reviewed').props.accessibilityState.busy).toBe(
        false
      );
    });
  });
});
