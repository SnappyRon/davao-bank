import React from 'react';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { quoteTimeDeposit, type TimeDepositQuote } from '@davao-bank/shared';
import { TimeDepositPlannerScreen } from '../screens/TimeDepositPlannerScreen';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let mockHideBalance = false;
const mockQuote = quoteTimeDeposit as jest.Mock;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
}));

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/networkStatus', () => ({ reportNetworkResult: jest.fn() }));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({ hideBalance: mockHideBalance }),
}));

jest.mock('../components', () => {
  const React = jest.requireActual('react') as typeof import('react');
  const {
    Text: RNText,
    TextInput: RNTextInput,
    View,
  } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    FeatureScreen: ({ children }: { children: ReactNode }) =>
      React.createElement(View, null, children),
    Text: ({ children }: { children: ReactNode }) =>
      React.createElement(RNText, null, children),
    Card: ({ children }: { children: ReactNode }) =>
      React.createElement(View, null, children),
    Chip: ({ label }: { label: string }) =>
      React.createElement(RNText, { accessibilityRole: 'button' }, label),
    AmountText: ({
      amountCentavos,
      hidden,
    }: {
      amountCentavos: number;
      hidden?: boolean;
    }) =>
      React.createElement(
        RNText,
        null,
        hidden ? '₱••••••' : `₱${(amountCentavos / 100).toFixed(2)}`
      ),
    EmptyState: ({ title, description }: { title: string; description?: string }) =>
      React.createElement(
        View,
        null,
        React.createElement(RNText, null, title),
        description ? React.createElement(RNText, null, description) : null
      ),
    Skeleton: () => React.createElement(View, { testID: 'td-planner-skeleton' }),
    Pressable: ({
      children,
      accessibilityLabel,
      onPress,
    }: {
      children: ReactNode;
      accessibilityLabel?: string;
      onPress?: () => void;
    }) =>
      React.createElement(
        RNText,
        { accessibilityRole: 'button', accessibilityLabel, onPress },
        children
      ),
    GroupedList: ({ children }: { children: ReactNode }) =>
      React.createElement(View, null, children),
    ListHairline: () => React.createElement(View, null),
    groupedListStyles: { row: {}, disc: {} },
    LIST_ICON_SIZE: 20,
    TextField: ({
      label,
      value,
      error,
      onChangeText,
      maxFontSizeMultiplier,
    }: {
      label: string;
      value: string;
      error?: string | null;
      onChangeText?: (text: string) => void;
      maxFontSizeMultiplier?: number;
    }) =>
      React.createElement(
        View,
        null,
        React.createElement(RNText, null, label),
        React.createElement(RNTextInput, {
          accessibilityLabel: label,
          value,
          onChangeText,
          maxFontSizeMultiplier,
        }),
        error
          ? React.createElement(
              RNText,
              { accessibilityRole: 'alert', accessibilityLiveRegion: 'polite' },
              error
            )
          : null
      ),
  };
});

jest.mock('@davao-bank/shared', () => {
  const actual = jest.requireActual('@davao-bank/shared');
  return { ...actual, quoteTimeDeposit: jest.fn() };
});

const quotes: TimeDepositQuote[] = [
  {
    principal_cents: 5_000_000,
    term_days: 90,
    annual_rate_bps: 375,
    annual_rate_percent: 3.75,
    projected_interest_cents: 46_875,
    maturity_amount_cents: 5_046_875,
    as_of_date: '2026-11-26',
    maturity_date: '2027-02-24',
    day_count_basis: 360,
  },
];

describe('TimeDepositPlannerScreen', () => {
  beforeEach(() => {
    mockHideBalance = false;
    mockQuote.mockReset();
    mockQuote.mockResolvedValue({ data: quotes, error: null });
  });

  it('quotes the default principal once and shows the result', async () => {
    await render(<TimeDepositPlannerScreen />);
    await waitFor(() =>
      expect(screen.getByText('Projected maturity value')).toBeTruthy()
    );
    expect(screen.getByLabelText('Principal amount').props.maxFontSizeMultiplier).toBe(
      1.4
    );
    expect(mockQuote).toHaveBeenCalledTimes(1);
    expect(mockQuote).toHaveBeenCalledWith(expect.anything(), 5_000_000, null);
    expect(screen.queryByTestId('td-planner-skeleton')).toBeNull();
  });

  it('debounces typing and keeps the last quotes on screen', async () => {
    await render(<TimeDepositPlannerScreen />);
    await waitFor(() =>
      expect(screen.getByText('Projected maturity value')).toBeTruthy()
    );

    fireEvent.changeText(screen.getByLabelText('Principal amount'), '100,000');
    expect(screen.queryByTestId('td-planner-skeleton')).toBeNull();
    expect(mockQuote).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(mockQuote).toHaveBeenCalledWith(expect.anything(), 10_000_000, null);
    });
    expect(mockQuote).toHaveBeenCalledTimes(2);
  });

  it('masks projected amounts when balances are hidden', async () => {
    mockHideBalance = true;
    await render(<TimeDepositPlannerScreen />);
    await waitFor(() =>
      expect(screen.getByText('Projected maturity value')).toBeTruthy()
    );
    expect(screen.getAllByText('₱••••••').length).toBeGreaterThanOrEqual(4);
    expect(screen.queryByText('₱50,468.75')).toBeNull();
  });

  it('shows an inline validation error for an amount below the minimum', async () => {
    await render(<TimeDepositPlannerScreen />);
    await waitFor(() =>
      expect(screen.getByText('Projected maturity value')).toBeTruthy()
    );
    fireEvent.changeText(screen.getByLabelText('Principal amount'), '500');
    await waitFor(() =>
      expect(
        screen.getByText('Enter an amount from ₱1,000.00 to ₱100,000,000.00.')
      ).toBeTruthy()
    );
  });
});
