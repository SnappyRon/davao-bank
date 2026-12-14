import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';

declare const global: { IS_REACT_ACT_ENVIRONMENT?: boolean };
global.IS_REACT_ACT_ENVIRONMENT = true;

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockRouteParams = {
  CardDetail: undefined as unknown,
  CardStatement: undefined as unknown,
};

let mockHideBalance = false;
let mockAccountsLoading = false;
const mockToastShow = jest.fn();
const mockSetStringAsync = jest.fn();
const mockGetUser = jest.fn();
const mockFocusCleanups: Array<() => void> = [];
let mockAppStateListeners: Array<(state: string) => void> = [];
const mockConfirmMoneyAction = jest.fn();
const mockConfirmBiometricPayment = jest.fn();
const mockFetchMyCards = jest.fn();
const mockFetchUserProfile = jest.fn();
const mockFetchCardStatement = jest.fn();
const mockFetchCardTransactions = jest.fn();
const mockFetchAccountBalances = jest.fn();
let mockAccounts: AccountBalance[] = [];
const mockRevealCardSecrets = jest.fn();
const mockSetCardFrozen = jest.fn();
const mockSetCardOnlinePurchases = jest.fn();
const mockSetCardDailyLimit = jest.fn();
const mockReplaceCard = jest.fn();
const mockPayCardBill = jest.fn();
const mockTriggerChallenge = jest.fn();

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
    useRoute: () => ({
      params: mockRouteParams.CardDetail ?? mockRouteParams.CardStatement,
    }),
    useFocusEffect: (cb: () => void | (() => void)) =>
      useEffect(() => {
        const cleanup = cb();
        if (typeof cleanup === 'function') mockFocusCleanups.push(cleanup);
        return () => {
          if (typeof cleanup === 'function') cleanup();
        };
      }, [cb]),
    useIsFocused: () => true,
    usePreventRemove: jest.fn(),
  };
});

jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error', Warning: 'warning' },
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-clipboard', () => ({
  setStringAsync: (...args: unknown[]) => mockSetStringAsync(...args),
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('../components/Toast', () => ({
  ...jest.requireActual('../components/Toast'),
  useToast: () => ({ show: mockToastShow, dismiss: jest.fn() }),
}));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    hideBalance: mockHideBalance,
    confirmMoneyAction: mockConfirmMoneyAction,
    confirmBiometricPayment: mockConfirmBiometricPayment,
  }),
}));

jest.mock('../context/PasswordPromptContext', () => ({
  ...jest.requireActual('../context/PasswordPromptContext'),
  useTotpPrompt: () => jest.fn(async () => ({ success: true })),
}));

jest.mock('../hooks/useFeatureAccounts', () => ({
  useFeatureAccounts: () => ({
    accounts: mockAccounts,
    accountsLoading: mockAccountsLoading,
    accountError: null,
    loadAccounts: jest.fn(),
  }),
}));

jest.mock('../hooks/useRiskChallenge', () => ({
  useRiskChallenge: () => ({
    triggerChallenge: mockTriggerChallenge,
    challengeSheet: null,
    isChallengeActive: false,
  }),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    auth: { getUser: (...args: unknown[]) => mockGetUser(...args) },
  },
}));

jest.mock('@davao-bank/shared', () => ({
  ...jest.requireActual('@davao-bank/shared'),
  fetchMyCards: (...args: unknown[]) => mockFetchMyCards(...args),
  fetchUserProfile: (...args: unknown[]) => mockFetchUserProfile(...args),
  fetchCardStatement: (...args: unknown[]) => mockFetchCardStatement(...args),
  fetchCardTransactions: (...args: unknown[]) => mockFetchCardTransactions(...args),
  fetchAccountBalances: (...args: unknown[]) => mockFetchAccountBalances(...args),
  revealCardSecrets: (...args: unknown[]) => mockRevealCardSecrets(...args),
  setCardFrozen: (...args: unknown[]) => mockSetCardFrozen(...args),
  setCardOnlinePurchases: (...args: unknown[]) => mockSetCardOnlinePurchases(...args),
  setCardDailyLimit: (...args: unknown[]) => mockSetCardDailyLimit(...args),
  replaceCard: (...args: unknown[]) => mockReplaceCard(...args),
  payCardBill: (...args: unknown[]) => mockPayCardBill(...args),
}));

import {
  APPLE_WALLET_COPY,
  CARD_ACTIVITY_EMPTY_COPY,
  CardsScreen,
  CARDS_EMPTY_COPY,
  CARDS_ERROR_COPY,
} from '../screens/CardsScreen';
import { AccountPickerSheet } from '../components/AccountPickerSheet';
import { CardDetailScreen } from '../screens/CardDetailScreen';
import { CardStatementScreen } from '../screens/CardStatementScreen';
import { SERVICES_ENABLED } from '../screens/MoreServicesScreen';
import type {
  AccountBalance,
  CardStatement,
  CreditCardSummary,
  DigitalDebitCard,
} from '@davao-bank/shared';

const debitCard: DigitalDebitCard = {
  id: 'debit-1',
  masked_last4: '0003',
  expiry_month: 11,
  expiry_year: 2029,
  status: 'active',
  online_purchases_enabled: true,
  daily_limit_cents: 50000000,
  remaining_card_day_spend_cents: 30000000,
  linked_account_id: 'acc-1',
  display_number: '•••• 0003',
  linked_account_last4: '8921',
  linked_account_type: 'savings',
  linked_account_label: 'Savings •• 8921',
};

const frozenDebitCard: DigitalDebitCard = {
  id: 'debit-2',
  masked_last4: '5769',
  expiry_month: 8,
  expiry_year: 2028,
  status: 'frozen',
  online_purchases_enabled: false,
  daily_limit_cents: 20000000,
  remaining_card_day_spend_cents: 10000000,
  linked_account_id: 'acc-2',
  display_number: '•••• 5769',
  linked_account_last4: '5769',
  linked_account_type: 'checking',
  linked_account_label: 'Checking •• 5769',
};

const creditCard: CreditCardSummary = {
  id: 'credit-1',
  biller_id: 'biller-1',
  masked_last4: '0099',
  credit_limit_cents: 10000000,
  status: 'active',
  amount_due_cents: 250000,
  available_credit_cents: 9750000,
  minimum_due_cents: 50000,
  due_date: '2026-12-15',
  statement_id: 'statement-1',
};

const statement: CardStatement = {
  id: 'statement-1',
  period_start: '2026-11-01',
  period_end: '2026-11-30',
  issued_at: '2026-11-30T00:00:00Z',
  due_date: '2026-12-15',
  total_due_cents: 500000,
  minimum_due_cents: 50000,
  amount_due_cents: 250000,
  paid_cents: 250000,
  payment_reference: 'DBCC-12345678',
};

const authorized = { success: true };

const savingsAccount: AccountBalance = {
  account_id: 'acc-1',
  user_id: 'usr-1',
  account_number: '1078958921',
  type: 'savings',
  currency: 'PHP',
  status: 'active',
  balance: 1000000,
  ledger_entry_count: 1,
  last_activity_at: null,
};

const checkingAccount: AccountBalance = {
  account_id: 'acc-2',
  user_id: 'usr-1',
  account_number: '1078955769',
  type: 'checking',
  currency: 'PHP',
  status: 'active',
  balance: 500000,
  ledger_entry_count: 1,
  last_activity_at: null,
};

const manyAccounts: AccountBalance[] = Array.from({ length: 15 }, (_, index) => ({
  ...savingsAccount,
  account_id: `acc-${index + 1}`,
  account_number: `107895${String(1000 + index)}`,
}));

const manyDebitCards: DigitalDebitCard[] = manyAccounts.map((account, index) => {
  const last4 = account.account_number.slice(-4);
  return {
    ...debitCard,
    id: `debit-many-${index + 1}`,
    masked_last4: last4,
    linked_account_id: account.account_id,
    linked_account_label: `Savings •• ${last4}`,
    linked_account_last4: last4,
  };
});

describe('Phase 9 · Stage 9L — Cards screens', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHideBalance = false;
    mockAccountsLoading = false;
    mockAccounts = [savingsAccount, checkingAccount];
    mockFocusCleanups.length = 0;
    mockAppStateListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _type: string,
      listener: (state: string) => void
    ) => {
      mockAppStateListeners.push(listener);
      return { remove: jest.fn() };
    }) as unknown as typeof AppState.addEventListener);
    mockRouteParams.CardDetail = undefined;
    mockRouteParams.CardStatement = undefined;
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'usr-1' } },
      error: null,
    });
    mockFetchUserProfile.mockResolvedValue({
      data: { full_name: 'Juan Davao' },
      error: null,
    });
    mockSetStringAsync.mockResolvedValue(undefined);
    mockFetchMyCards.mockResolvedValue({
      data: {
        debit_cards: [debitCard, frozenDebitCard],
        credit_card: creditCard,
        statements: [statement],
      },
      error: null,
    });
    mockFetchCardStatement.mockResolvedValue({ data: statement, error: null });
    mockFetchCardTransactions.mockResolvedValue({
      data: [
        {
          id: 'tx-1',
          label: 'Card merchant payment · Durian City Bakery',
          reference: 'DB-8F04-3910',
          amount_cents: 12500,
          created_at: '2026-11-26T02:00:00Z',
          type: 'card_merchant_payment',
        },
      ],
      error: null,
    });
    mockConfirmMoneyAction.mockResolvedValue(authorized);
    mockConfirmBiometricPayment.mockResolvedValue(authorized);
    mockRevealCardSecrets.mockResolvedValue({
      data: {
        pan: '9900000000000003',
        cvv: '123',
        expiry: '11/29',
        display_until: null,
      },
      error: null,
    });
    mockSetCardFrozen.mockResolvedValue({ data: { success: true }, error: null });
    mockSetCardOnlinePurchases.mockResolvedValue({
      data: { success: true },
      error: null,
    });
    mockSetCardDailyLimit.mockResolvedValue({ data: { success: true }, error: null });
    mockReplaceCard.mockResolvedValue({ data: { success: true }, error: null });
    mockPayCardBill.mockResolvedValue({
      data: {
        success: true,
        id: 'tx-2',
        transaction_id: 'tx-2',
        reference: 'DB-AB12-CD34',
        amountCents: 250000,
        idempotentReplay: false,
      },
      error: null,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('shows one realistic card face per account plus the credit card in a paged carousel', async () => {
    await render(<CardsScreen />);

    expect(await screen.findByTestId('card-carousel')).toBeTruthy();
    expect(screen.getByTestId('debit-card-face-0003')).toBeTruthy();
    expect(screen.getByTestId('debit-card-face-5769')).toBeTruthy();
    expect(screen.getByTestId('credit-card-face-0099')).toBeTruthy();
    expect(screen.getByText('•••• •••• •••• 0003')).toBeTruthy();
    expect(screen.getByText('•••• •••• •••• 5769')).toBeTruthy();
    expect(screen.getByText('•••• •••• •••• 0099')).toBeTruthy();
    expect(screen.getByText('VALID THRU 11/29')).toBeTruthy();
    expect(screen.getAllByText('Juan Davao').length).toBe(3);
    expect(screen.getAllByText('Savings •• 8921').length).toBeGreaterThan(0);
    expect(screen.getByText('Checking •• 5769')).toBeTruthy();
    expect(screen.getByText('Frozen')).toBeTruthy();
    expect(screen.getByTestId('card-frozen-overlay')).toBeTruthy();
    expect(screen.getAllByTestId('card-contactless-mark').length).toBe(2);
    expect(screen.getAllByLabelText(/contactless payment/).length).toBe(2);
    expect(screen.getByTestId('selected-card-label')).toBeTruthy();
    expect(screen.getAllByText('Savings •• 8921').length).toBeGreaterThan(1);
    expect(screen.getByText('Card 1 of 3')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Go to card/ }).length).toBe(3);
  });

  it('moves the selected card with the page dots', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    await fireEvent.press(screen.getByRole('button', { name: 'Go to card 2' }));

    expect(screen.getByTestId('selected-card-label')).toBeTruthy();
    expect(screen.getAllByText('Checking •• 5769').length).toBeGreaterThan(1);
    expect(screen.getByText('Card 2 of 3')).toBeTruthy();
  });

  it('uses the position label instead of dots when there are more than five cards', async () => {
    mockFetchMyCards.mockResolvedValue({
      data: { debit_cards: manyDebitCards, credit_card: null, statements: [] },
      error: null,
    });
    mockAccounts = manyAccounts;

    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    expect(screen.getByText('Card 1 of 15')).toBeTruthy();
    expect(screen.queryByTestId('card-carousel-dots')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /Go to card/ })).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Choose account' })).toBeTruthy();
    expect(screen.getByTestId('card-quick-actions')).toBeTruthy();
  });

  it('jumps to the matching card from the account picker', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    expect(screen.getByText('Card 1 of 3')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Choose account' }));
    await fireEvent.press(
      await screen.findByRole('button', { name: /Checking •• 5769/ })
    );

    expect(screen.getByText('Card 2 of 3')).toBeTruthy();
    expect(screen.getAllByText('Checking •• 5769').length).toBeGreaterThan(1);
    expect(screen.queryByRole('button', { name: /Checking •• 5769/ })).toBeNull();
  });

  it('uses one 4-button action row and no duplicate service rows or legacy banners', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    expect(screen.getByTestId('card-quick-actions')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show details' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Freeze' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Limits' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Wallet' })).toBeTruthy();
    expect(screen.queryByText('Card services')).toBeNull();
    expect(screen.queryByText('Card details')).toBeNull();
    expect(screen.queryByText(/ — /)).toBeNull();
    expect(screen.queryByText(/biller/i)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Show details' }));
    expect(mockNavigate).toHaveBeenCalledWith('CardDetail', {
      card: debitCard,
      focus: 'details',
    });
  });

  it('uses an eye icon for Show details and no card-brand logos', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    const faceSource = fs.readFileSync(
      path.join(__dirname, '../components/DigitalCardFace.tsx'),
      'utf8'
    );
    expect(faceSource).not.toMatch(/visa|mastercard|amex/i);
    const screenSource = fs.readFileSync(
      path.join(__dirname, '../screens/CardsScreen.tsx'),
      'utf8'
    );
    expect(screenSource).toMatch(/Eye size=/);
    expect(screenSource.indexOf('Eye size=')).toBeLessThan(
      screenSource.indexOf('Snowflake size=')
    );
  });

  it('freezes the selected card after step-up and shows the frosted overlay', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    await fireEvent.press(screen.getByRole('button', { name: 'Freeze' }));

    await waitFor(() => {
      expect(mockConfirmMoneyAction).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Freeze card' })
      );
    });
    await waitFor(() => {
      expect(mockSetCardFrozen).toHaveBeenCalledWith(
        expect.anything(),
        'debit-1',
        true,
        debitCard
      );
    });
    expect(mockToastShow).toHaveBeenCalledWith('Card frozen');
    expect(screen.getAllByTestId('card-frozen-overlay').length).toBe(2);
  });

  it('shows only the licensing disclaimer inside the Wallet sheet', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    await fireEvent.press(screen.getByRole('button', { name: 'Wallet' }));

    expect(await screen.findByText(APPLE_WALLET_COPY)).toBeTruthy();
    expect(screen.queryByText(/licensed card issuer/)).toBeNull();
    const source = fs.readFileSync(
      path.join(__dirname, '../screens/CardsScreen.tsx'),
      'utf8'
    );
    expect(source).not.toMatch(/PassKit|pkpass|apple-?logo/i);
  });

  it('uses the real card activity list with readable labels and no floating inbox icon', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    expect(screen.getByTestId('card-activity-list')).toBeTruthy();
    expect(screen.queryByTestId('card-activity-empty')).toBeNull();
    expect(screen.getByText('Card merchant payment · Durian City Bakery')).toBeTruthy();
    expect(screen.getByText('DB-8F04-3910')).toBeTruthy();
    const source = fs.readFileSync(
      path.join(__dirname, '../screens/CardsScreen.tsx'),
      'utf8'
    );
    expect(source).toMatch(/card-activity-empty[\s\S]{0,200}Receipt/);
  });

  it('scopes activity to the selected card family', async () => {
    mockFetchCardTransactions.mockResolvedValue({
      data: [
        {
          id: 'tx-1',
          label: 'Card merchant payment · Durian City Bakery',
          reference: 'DB-8F04-3910',
          amount_cents: 12500,
          created_at: '2026-11-26T02:00:00Z',
          type: 'card_merchant_payment',
        },
        {
          id: 'tx-2',
          label: 'Card payment · Davao Bank Card',
          reference: 'DB-AB12-CD34',
          amount_cents: 250000,
          created_at: '2026-11-25T02:00:00Z',
          type: 'card_payment',
        },
      ],
      error: null,
    });
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    expect(screen.getByTestId('card-activity-list')).toBeTruthy();
    expect(screen.queryByText('Card payment · Davao Bank Card')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Go to card 3' }));

    expect(screen.getByText('Card payment · Davao Bank Card')).toBeTruthy();
    expect(screen.queryByText('Card merchant payment · Durian City Bakery')).toBeNull();
  });

  it('shows a proper empty state when there are no card payments', async () => {
    mockFetchCardTransactions.mockResolvedValue({ data: [], error: null });
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    expect(screen.getByTestId('card-activity-empty')).toBeTruthy();
    expect(screen.getByText(CARD_ACTIVITY_EMPTY_COPY)).toBeTruthy();
    expect(screen.queryByTestId('card-activity-list')).toBeNull();
  });

  it('masks every card amount when hide balance is on', async () => {
    mockHideBalance = true;
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    expect(screen.queryByText('₱125.00')).toBeNull();
    expect(screen.getAllByText('₱••••••').length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByRole('button', { name: 'Go to card 3' }));
    expect(await screen.findByTestId('credit-card-summary')).toBeTruthy();
    expect(screen.queryByText('₱2,500.00')).toBeNull();
    expect(screen.getAllByText('₱••••••').length).toBeGreaterThan(2);
  });

  it('shows friendly copy and Try again without raw errors when the backend fails', async () => {
    mockFetchMyCards.mockResolvedValueOnce({
      data: null,
      error: 'permission denied for function get_my_cards',
    });

    await render(<CardsScreen />);

    expect(await screen.findByText(CARDS_ERROR_COPY)).toBeTruthy();
    expect(screen.queryByText(CARDS_EMPTY_COPY)).toBeNull();
    expect(screen.queryByText(/permission denied/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(mockFetchMyCards).toHaveBeenCalledTimes(2));
  });

  it('shows the same empty state when the backend returns no cards', async () => {
    mockFetchMyCards.mockResolvedValueOnce({
      data: { debit_cards: [], credit_card: null, statements: [] },
      error: null,
    });

    await render(<CardsScreen />);

    expect(await screen.findByText(CARDS_EMPTY_COPY)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('keeps Cards discoverable in More services', () => {
    expect(SERVICES_ENABLED.has('credit_card')).toBe(true);
  });

  it('reveals full card secrets on the card face with an announced 30-second countdown', async () => {
    jest.useFakeTimers();
    const announceSpy = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);

    await fireEvent.press(screen.getByRole('button', { name: /Show card details/ }));

    await waitFor(() => {
      expect(mockConfirmMoneyAction).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Reveal card details' })
      );
    });
    expect(mockRevealCardSecrets).toHaveBeenCalledWith(expect.anything(), 'debit-1');

    const face = screen.getByTestId('debit-card-face-0003');
    expect(within(face).getByText('9900 0000 0000 0003')).toBeTruthy();
    expect(within(face).getByText('VALID THRU 11/29')).toBeTruthy();
    expect(within(face).getByText('CVV 123')).toBeTruthy();
    expect(face.props.accessibilityLabel).toMatch(/CVV 123/);
    expect(face.props.accessibilityLabel).toMatch(/cardholder Juan Davao/);

    const countdown = screen.getByTestId('card-details-countdown');
    expect(within(countdown).getByText('Hides in 30s')).toBeTruthy();
    expect(countdown.props.accessibilityLiveRegion).toBe('polite');
    // Copy controls sit directly below the face, not inside its image stop.
    const revealSection = screen.getByTestId('card-reveal-section');
    expect(
      within(revealSection).getByRole('button', { name: 'Copy card number' })
    ).toBeTruthy();
    expect(
      within(revealSection).getByRole('button', { name: 'Copy expiry' })
    ).toBeTruthy();
    expect(within(revealSection).getByRole('button', { name: 'Copy CVV' })).toBeTruthy();
    expect(within(face).queryByRole('button', { name: 'Copy card number' })).toBeNull();

    await act(async () => {
      jest.advanceTimersByTime(1_000);
    });
    expect(screen.getByText('Hides in 29s')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(29_000);
    });
    expect(screen.queryByText('9900 0000 0000 0003')).toBeNull();
    expect(screen.getByText('•••• •••• •••• 0003')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Show card details/ })).toBeTruthy();
    expect(announceSpy).toHaveBeenCalledWith('Card details hidden');
  });

  it('does not call the reveal RPC when step-up is cancelled', async () => {
    mockRouteParams.CardDetail = { card: debitCard };
    mockConfirmMoneyAction.mockResolvedValueOnce({
      success: false,
      cancelled: true,
    });
    await render(<CardDetailScreen />);

    await fireEvent.press(screen.getByRole('button', { name: /Show card details/ }));

    expect(
      await screen.findByText('Authorization cancelled. No card details were shown.')
    ).toBeTruthy();
    const alert = screen.getByTestId('card-detail-error');
    expect(alert.props.accessibilityRole).toBe('alert');
    expect(alert.props.accessibilityLiveRegion).toBe('polite');
    expect(mockRevealCardSecrets).not.toHaveBeenCalled();
  });

  it('copies revealed values and shows the copy toast', async () => {
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /Show card details/ }));
    await screen.findByText('9900 0000 0000 0003');

    await fireEvent.press(screen.getByRole('button', { name: 'Copy card number' }));

    await waitFor(() => {
      expect(mockSetStringAsync).toHaveBeenCalledWith('9900000000000003');
    });
    expect(mockToastShow).toHaveBeenCalledWith('Card number copied');
  });

  it('hides revealed details immediately when the app is backgrounded', async () => {
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /Show card details/ }));
    await screen.findByText('9900 0000 0000 0003');
    expect(mockAppStateListeners.length).toBeGreaterThan(0);

    await act(async () => {
      mockAppStateListeners.forEach((listener) => listener('background'));
    });

    expect(screen.queryByText('9900 0000 0000 0003')).toBeNull();
  });

  it('hides revealed details when the screen loses focus', async () => {
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /Show card details/ }));
    await screen.findByText('9900 0000 0000 0003');
    expect(mockFocusCleanups.length).toBeGreaterThan(0);

    await act(async () => {
      mockFocusCleanups.forEach((cleanup) => cleanup());
    });

    expect(screen.queryByText('9900 0000 0000 0003')).toBeNull();
  });

  it('masks the remaining daily amount when hide balance is on', async () => {
    mockHideBalance = true;
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);

    expect(await screen.findByText('Daily limit')).toBeTruthy();
    expect(screen.queryByText('₱300,000.00')).toBeNull();
    expect(screen.getAllByText('₱••••••').length).toBeGreaterThan(0);
  });

  it('routes freeze, online toggle and daily limit through audited RPC wrappers', async () => {
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Freeze card' }));
    await waitFor(() => {
      expect(mockSetCardFrozen).toHaveBeenCalledWith(
        expect.anything(),
        'debit-1',
        true,
        debitCard
      );
    });

    await fireEvent(
      screen.getByRole('switch', { name: 'Online purchases' }),
      'valueChange',
      false
    );
    await waitFor(() => {
      expect(mockSetCardOnlinePurchases).toHaveBeenCalledWith(
        expect.anything(),
        'debit-1',
        false,
        expect.objectContaining({ id: 'debit-1' })
      );
    });

    await fireEvent.changeText(screen.getByLabelText('Daily card limit'), '250000');
    await fireEvent.press(screen.getByRole('button', { name: 'Save daily limit' }));
    await waitFor(() => {
      expect(mockSetCardDailyLimit).toHaveBeenCalledWith(
        expect.anything(),
        'debit-1',
        25000000,
        expect.objectContaining({ id: 'debit-1' })
      );
    });
  });

  it('pays a credit statement with one idempotency key after authorization', async () => {
    mockRouteParams.CardStatement = { statement, creditCard };
    await render(<CardStatementScreen />);

    expect(screen.getAllByText('₱2,500.00').length).toBeGreaterThan(0);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Pay from Choose account' })
    );
    await fireEvent.press(screen.getByRole('button', { name: /Savings •• 8921/ }));

    await fireEvent.press(screen.getByRole('button', { name: 'Pay ₱2,500.00' }));

    await waitFor(() => {
      expect(mockConfirmBiometricPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Authorize card payment',
          message: 'Confirm payment of ₱2,500.00 to Davao Bank Card',
        })
      );
    });
    await waitFor(() => {
      expect(mockPayCardBill).toHaveBeenCalledTimes(1);
    });
    expect(mockPayCardBill).toHaveBeenCalledWith(expect.anything(), {
      fromAccountId: 'acc-1',
      billerId: 'biller-1',
      reference: 'DBCC-12345678',
      amountCents: 250000,
      idempotencyKey: expect.any(String),
    });
    expect(await screen.findByText('Card payment complete')).toBeTruthy();
  });

  it('does not call the payment RPC when authorization is cancelled', async () => {
    mockRouteParams.CardStatement = { statement, creditCard };
    mockConfirmBiometricPayment.mockResolvedValue({
      success: false,
      cancelled: true,
    });
    await render(<CardStatementScreen />);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Pay from Choose account' })
    );
    await fireEvent.press(screen.getByRole('button', { name: /Savings •• 8921/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pay ₱2,500.00' }));

    await waitFor(() => {
      expect(screen.getByText('Not authorized. Nothing was sent.')).toBeTruthy();
    });
    const alert = screen.getByTestId('card-payment-error');
    expect(alert.props.accessibilityRole).toBe('alert');
    expect(alert.props.accessibilityLiveRegion).toBe('polite');
    expect(mockPayCardBill).not.toHaveBeenCalled();
  });

  it('reuses the same idempotency key when step-up expires mid-payment', async () => {
    mockRouteParams.CardStatement = { statement, creditCard };
    mockPayCardBill
      .mockResolvedValueOnce({ data: null, error: 'STEP_UP_REQUIRED' })
      .mockResolvedValueOnce({
        data: {
          success: true,
          id: 'tx-2',
          transaction_id: 'tx-2',
          reference: null,
          amountCents: 250000,
          idempotentReplay: false,
        },
        error: null,
      });
    await render(<CardStatementScreen />);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Pay from Choose account' })
    );
    await fireEvent.press(screen.getByRole('button', { name: /Savings •• 8921/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Pay ₱2,500.00' }));

    await waitFor(() => {
      expect(mockPayCardBill).toHaveBeenCalledTimes(2);
    });
    const firstKey = mockPayCardBill.mock.calls[0][1].idempotencyKey;
    const secondKey = mockPayCardBill.mock.calls[1][1].idempotencyKey;
    expect(firstKey).toBeTruthy();
    expect(secondKey).toBe(firstKey);
  });

  it('jumps to the credit card from the account picker even with many accounts', async () => {
    mockFetchMyCards.mockResolvedValue({
      data: { debit_cards: manyDebitCards, credit_card: creditCard, statements: [] },
      error: null,
    });
    mockAccounts = manyAccounts;

    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    await fireEvent.press(screen.getByRole('button', { name: 'Choose account' }));
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Credit card •• 0099' })
    );

    expect(screen.getByText('Card 16 of 16')).toBeTruthy();
    expect(screen.getAllByText('Credit card •• 0099').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Credit card •• 0099' })).toBeNull();
  });

  it('navigates to the statement from the credit card action row', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    await fireEvent.press(screen.getByRole('button', { name: 'Go to card 3' }));
    await fireEvent.press(screen.getByRole('button', { name: 'View statement' }));
    expect(mockNavigate).toHaveBeenCalledWith('CardStatement', { statement, creditCard });
  });

  it('disables View statement when no statement exists', async () => {
    mockFetchMyCards.mockResolvedValue({
      data: { debit_cards: [debitCard], credit_card: creditCard, statements: [] },
      error: null,
    });
    mockFetchCardStatement.mockResolvedValue({ data: null, error: null });
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    await fireEvent.press(screen.getByRole('button', { name: 'Go to card 2' }));

    const statementButton = screen.getByRole('button', {
      name: 'View statement, no statement available',
    });
    expect(statementButton.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(statementButton);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('opens the limits view directly from the Limits action', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    await fireEvent.press(screen.getByRole('button', { name: 'Limits' }));
    expect(mockNavigate).toHaveBeenCalledWith('CardDetail', {
      card: debitCard,
      focus: 'limits',
    });
  });

  it('puts the daily limit first when the limits focus is requested', async () => {
    mockRouteParams.CardDetail = { card: debitCard, focus: 'limits' };
    await render(<CardDetailScreen />);
    expect(await screen.findByText('Card limits')).toBeTruthy();
    expect(screen.getByTestId('daily-limit-section')).toBeTruthy();
    const source = fs.readFileSync(
      path.join(__dirname, '../screens/CardDetailScreen.tsx'),
      'utf8'
    );
    expect(source).toMatch(/limitsFirst \? \([\s\S]{0,120}dailyLimitSection/);
  });

  it('does not open an empty account picker while accounts are loading', async () => {
    mockAccountsLoading = true;
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    const choose = screen.getByRole('button', { name: 'Choose account' });
    expect(choose.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(choose);
    expect(screen.queryByTestId('account-picker-loading')).toBeNull();
  });

  it('shows a loading state inside the account picker instead of a blank sheet', async () => {
    await render(
      <AccountPickerSheet
        visible
        accounts={[]}
        selectedAccountId={null}
        hideBalance={false}
        loading
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />
    );
    expect(screen.getByTestId('account-picker-loading')).toBeTruthy();
    expect(screen.getByText('Loading accounts…')).toBeTruthy();
  });

  it('returns to the cards list after a successful replacement', async () => {
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);

    await fireEvent.press(screen.getAllByRole('button', { name: 'Replace card' })[0]);
    await fireEvent.press(
      await screen
        .findAllByRole('button', { name: 'Replace card' })
        .then((buttons) => buttons[buttons.length - 1])
    );

    await waitFor(() => expect(mockReplaceCard).toHaveBeenCalledWith(expect.anything()));
    expect(mockToastShow).toHaveBeenCalledWith('Card replaced');
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it('shows the saved limit and remaining amount immediately after a successful save', async () => {
    const savedCard = {
      ...debitCard,
      daily_limit_cents: 25_000,
      remaining_card_day_spend_cents: 21_000,
    };
    mockSetCardDailyLimit.mockResolvedValueOnce({
      data: { success: true, daily_limit_cents: 25_000 },
      error: null,
    });
    mockFetchMyCards.mockResolvedValue({
      data: {
        debit_cards: [savedCard, frozenDebitCard],
        credit_card: creditCard,
        statements: [statement],
      },
      error: null,
    });
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);

    await fireEvent.changeText(screen.getByLabelText('Daily card limit'), '250.00');
    await fireEvent.press(screen.getByRole('button', { name: 'Save daily limit' }));

    await waitFor(() => {
      expect(mockToastShow).toHaveBeenCalledWith('Daily limit updated to ₱250.00');
    });
    expect(mockFetchMyCards).toHaveBeenCalledWith(expect.anything());
    await waitFor(() => {
      expect(screen.getByLabelText('Daily card limit').props.value).toBe('250.00');
    });
    expect(screen.getByText('₱210.00')).toBeTruthy();
  });

  it('leaves the limit unchanged when step-up is cancelled', async () => {
    mockConfirmMoneyAction.mockResolvedValueOnce({
      success: false,
      cancelled: true,
    });
    mockRouteParams.CardDetail = { card: debitCard };
    await render(<CardDetailScreen />);

    await fireEvent.changeText(screen.getByLabelText('Daily card limit'), '250.00');
    await fireEvent.press(screen.getByRole('button', { name: 'Save daily limit' }));

    expect(
      await screen.findByText('Authorization cancelled. The limit was not changed.')
    ).toBeTruthy();
    expect(mockSetCardDailyLimit).not.toHaveBeenCalled();
    expect(mockFetchMyCards).not.toHaveBeenCalled();
    expect(mockToastShow).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Daily card limit').props.value).toBe('250.00');
    expect(screen.getByText('₱300,000.00')).toBeTruthy();
  });

  it('shows a placeholder instead of ₱0.00 while the payment amount is invalid', async () => {
    mockRouteParams.CardStatement = { statement, creditCard };
    await render(<CardStatementScreen />);

    await fireEvent.changeText(screen.getByDisplayValue('2500.00'), '');

    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pay ₱0.00' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pay' })).toBeTruthy();
  });

  it('announces the freeze busy state while the RPC is pending', async () => {
    let resolveFreeze: (() => void) | undefined;
    mockSetCardFrozen.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFreeze = () =>
            resolve({ data: { success: true, status: 'frozen' }, error: null });
        })
    );
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');

    await fireEvent.press(screen.getByRole('button', { name: 'Freeze' }));

    const busyButton = await screen.findByRole('button', { name: 'Freezing card…' });
    expect(busyButton.props.accessibilityState.busy).toBe(true);
    expect(busyButton.props.accessibilityState.disabled).toBe(true);
    await act(async () => resolveFreeze?.());
  });

  it('hides decorative card layers while exposing the visible face text once', async () => {
    await render(<CardsScreen />);
    await screen.findByTestId('card-carousel');
    const face = screen.getByTestId('debit-card-face-0003');
    expect(face.props.accessibilityLabel).toMatch(/Debit card ending 0003/);
    expect(face.props.accessibilityLabel).toMatch(/expires 11\/29/);
    expect(face.props.accessibilityLabel).toMatch(/Savings •• 8921/);
    for (const id of ['card-chip', 'card-contactless-mark', 'card-frozen-overlay']) {
      expect(
        screen.getAllByTestId(id).every((node) => node.props.accessible === false)
      ).toBe(true);
    }
  });

  it('uses theme tokens for card metrics and 1.4 font caps for payment amounts', () => {
    const read = (relative: string) =>
      fs.readFileSync(path.join(__dirname, relative), 'utf8');
    const listSource = read('../screens/CardsScreen.tsx');
    const detailSource = read('../screens/CardDetailScreen.tsx');
    const statementSource = read('../screens/CardStatementScreen.tsx');
    const resultSource = read('../components/ResultView.tsx');

    expect(listSource).toMatch(/minHeight: size\.touch/);
    expect(detailSource).toMatch(/minHeight: size\.touch/);
    expect(statementSource).toMatch(/gap: spacing\.xs/);
    expect(listSource).not.toMatch(/minHeight: 44/);
    expect(detailSource).not.toMatch(/minHeight: 44/);
    expect(statementSource).not.toMatch(/gap: 2,/);
    expect(statementSource).toMatch(/maxFontSizeMultiplier=\{TEXT_MAX_SCALE\}/);
    expect(resultSource).toMatch(/maxFontSizeMultiplier=\{1\.4\}/);
  });
});
