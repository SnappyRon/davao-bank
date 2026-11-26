import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { View } from 'react-native';
import { fetchAccountBalances, toUserMessage } from '@davao-bank/shared';
import { FrozenMoneyGate } from '../components/FrozenMoneyGate';
import {
  BANTAY_PROTECT_FOOTER,
  BANTAY_PROTECT_INTRO,
  BANTAY_PROTECT_SECTIONS,
  BANK_INCIDENT_INBOX,
  BANK_INCIDENT_HOME_BANNER,
  BANK_INCIDENT_NOTICE,
  BANK_INCIDENT_KADA,
  BANK_INCIDENT_MONEY_GATE,
} from '../utils/incidentCopy';
import {
  BankIncidentProvider,
  BANK_INCIDENT_INACTIVE,
  useBankIncident,
} from '../context/BankIncidentContext';
import { notificationTitle } from '../screens/InboxScreen';
import { AddMoneyScreen } from '../screens/AddMoneyScreen';
import { BantayProtectScreen } from '../screens/BantayProtectScreen';

const mockRpc = jest.fn();
const mockGetUser = jest.fn();
const mockChannel = {
  on: jest.fn().mockReturnThis(),
  subscribe: jest.fn().mockReturnThis(),
  unsubscribe: jest.fn(),
};
const mockUseFocusEffect = jest.fn();

jest.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (fn: string, params?: unknown) => mockRpc(fn, params),
    auth: { getUser: () => mockGetUser() },
    channel: () => mockChannel,
    removeChannel: jest.fn(),
  },
}));

jest.mock('@davao-bank/shared', () => ({
  ...jest.requireActual('@davao-bank/shared'),
  fetchAccountBalances: jest.fn(),
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: (cb: () => void | (() => void)) => mockUseFocusEffect(cb),
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
}));

jest.mock('../context/PasswordPromptContext', () => ({
  ...jest.requireActual('../context/PasswordPromptContext'),
  useTotpPrompt: () => jest.fn(async () => ({ success: true })),
}));
jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({ hideBalance: false, confirmBiometricPayment: jest.fn() }),
}));
jest.mock('../components/StepUpSetupLink', () => ({ StepUpSetupLink: () => null }));
jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(),
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const countPhrase = (text: string, phrase: string): number =>
  text.split(phrase).length - 1;

describe('Stage 8X Bantay trust screen', () => {
  it('shows the six fixed sections, short paragraphs and a visible footer', async () => {
    const view = await render(<BantayProtectScreen />);

    expect(BANTAY_PROTECT_SECTIONS).toHaveLength(6);
    expect(view.getByText(BANTAY_PROTECT_INTRO)).toBeTruthy();
    for (const section of BANTAY_PROTECT_SECTIONS) {
      expect(view.getByText(section.heading)).toBeTruthy();
      expect(view.getByText(section.body)).toBeTruthy();
      expect(section.body.trim().split(/\s+/).length).toBeLessThanOrEqual(40);
    }
    expect(view.getByText(BANTAY_PROTECT_FOOTER)).toBeTruthy();
    expect(view.getByTestId('bantay-protect-footer')).toBeTruthy();
  });

  it('uses no guarantees, detection detail or invented timing', () => {
    const allCopy = [
      BANTAY_PROTECT_INTRO,
      BANTAY_PROTECT_FOOTER,
      ...BANTAY_PROTECT_SECTIONS.flatMap((section) => [section.heading, section.body]),
    ]
      .join(' ')
      .toLowerCase();
    const forbidden = [
      'guaranteed',
      '100%',
      'always safe',
      'cannot be hacked',
      'you will not be scammed',
      'we will protect you from everything',
      'your money is safe',
      'all clear',
      'resolved',
      'risk score',
      'high severity',
      'protective_lock',
      '15 minutes',
      'within minutes',
      'by tomorrow',
    ];
    for (const phrase of forbidden) expect(allCopy.includes(phrase)).toBe(false);
  });
});

describe('Stage 8X bank-wide incident UI', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    mockRpc.mockResolvedValue({ data: null, error: null });
    mockUseFocusEffect.mockImplementation(() => undefined);
  });

  it('shows the fixed money gate copy with no primary unlock action', async () => {
    const view = await render(
      <FrozenMoneyGate
        freeze={{
          locked: false,
          protective: false,
          unlockAfter: null,
          loading: false,
          refresh: jest.fn(async () => undefined),
        }}
        bankIncidentActive
        onConfirm={jest.fn()}
        onReadNotice={jest.fn()}
      />
    );

    expect(view.getByTestId('bank-incident-money-gate')).toBeTruthy();
    expect(view.getByText(BANK_INCIDENT_MONEY_GATE.title)).toBeTruthy();
    expect(view.getByText(BANK_INCIDENT_MONEY_GATE.body)).toBeTruthy();
    expect(view.getByText(BANK_INCIDENT_MONEY_GATE.link)).toBeTruthy();
    expect(view.queryByText('Confirm it’s me')).toBeNull();
    expect(view.queryByText('Open Bantay')).toBeNull();
  });

  it('keeps the mandatory anti-scam sentence once per incident message', () => {
    const messages = [
      BANK_INCIDENT_KADA.bubble,
      BANK_INCIDENT_MONEY_GATE.body,
      BANK_INCIDENT_INBOX.start.message,
    ];
    for (const message of messages) {
      expect(countPhrase(message, 'Davao Bank will never ask you to move money.')).toBe(
        1
      );
    }
    expect(typeof BANK_INCIDENT_NOTICE).toBe('string');
  });

  it('keeps app UI incident copy English-only', () => {
    expect(typeof BANK_INCIDENT_NOTICE).toBe('string');
    expect(typeof BANTAY_PROTECT_INTRO).toBe('string');
    const groups = [
      BANK_INCIDENT_HOME_BANNER,
      BANK_INCIDENT_KADA,
      BANK_INCIDENT_MONEY_GATE,
      BANK_INCIDENT_INBOX.start,
      BANK_INCIDENT_INBOX.end,
    ];
    for (const group of groups) {
      expect(Object.keys(group).some((key) => ['en', 'fil', 'ceb'].includes(key))).toBe(
        false
      );
      for (const value of Object.values(group)) expect(typeof value).toBe('string');
    }
  });

  it('maps BANK_PAUSED to the canonical incident notice', () => {
    expect(toUserMessage({ code: 'BANK_PAUSED', message: 'raw database detail' })).toBe(
      'Davao Bank is checking an issue across the app. Outgoing money is paused for everyone. Your balance is unchanged. We will never ask you to move money.'
    );
  });

  it('gives incident inbox rows the fixed titles', () => {
    expect(notificationTitle('bank_incident')).toBe('Bank-wide safety pause');
    expect(notificationTitle('bantay_bank_incident_end')).toBe(
      'Bank-wide check finished'
    );
  });

  it('reads bank status once and refreshes on focus', async () => {
    await render(
      <BankIncidentProvider>
        <View />
      </BankIncidentProvider>
    );
    await waitFor(() =>
      expect(mockRpc).toHaveBeenCalledWith('get_bank_status', undefined)
    );
    const beforeFocus = mockRpc.mock.calls.length;

    const focusCallback = mockUseFocusEffect.mock.calls[0][0];
    focusCallback();
    await waitFor(() => expect(mockRpc.mock.calls.length).toBeGreaterThan(beforeFocus));
  });

  it('blocks a money screen before it reads accounts or calls a money RPC', async () => {
    mockRpc.mockImplementation((fn: string) => {
      if (fn === 'get_bank_status') {
        return Promise.resolve({
          data: {
            active: true,
            started_at: '2026-11-26T00:00:00.000Z',
            reason_public: null,
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    const view = await render(
      <BankIncidentProvider>
        <AddMoneyScreen />
      </BankIncidentProvider>
    );

    expect(await view.findByTestId('bank-incident-money-gate')).toBeTruthy();
    expect(fetchAccountBalances).not.toHaveBeenCalled();
    expect(mockRpc.mock.calls.map(([fn]) => fn)).not.toContain('execute_deposit');
  });

  it('refreshes when an incident notification arrives over Realtime', async () => {
    await render(
      <BankIncidentProvider>
        <View />
      </BankIncidentProvider>
    );
    await waitFor(() => expect(mockGetUser).toHaveBeenCalled());
    await waitFor(() => expect(mockChannel.on).toHaveBeenCalled());
    const beforeNotice = mockRpc.mock.calls.length;
    const handler = mockChannel.on.mock.calls.at(-1)?.[2] as
      ((payload: { new: { type: string } }) => void) | undefined;

    handler?.({ new: { type: 'bank_incident' } });
    await waitFor(() => expect(mockRpc.mock.calls.length).toBeGreaterThan(beforeNotice));
  });

  it('uses the inactive context default outside the app shell', async () => {
    let observed: unknown = null;
    const Reader = () => {
      observed = useBankIncident();
      return null;
    };
    await render(<Reader />);
    expect(observed).toEqual(BANK_INCIDENT_INACTIVE);
  });
});
