import React from 'react';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { fetchMySavingsGoals, type SavingsGoal } from '@davao-bank/shared';
import { SavingsGoalsScreen } from '../screens/SavingsGoalsScreen';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let mockHideBalance = false;
const mockShowConfirmation = jest.fn();
const mockFeatureScreenProps: Array<{ isDirty?: boolean }> = [];

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useFocusEffect: (cb: () => void) => cb(),
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error', Warning: 'warning' },
}));

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/networkStatus', () => ({ reportNetworkResult: jest.fn() }));

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({ hideBalance: mockHideBalance }),
}));

jest.mock('../hooks/useConfirmSheet', () => ({
  useConfirmSheet: () => ({
    showConfirmation: mockShowConfirmation,
    confirmSheet: null,
  }),
}));

jest.mock('../components', () => {
  const React = jest.requireActual('react') as typeof import('react');
  const {
    Text: RNText,
    TextInput: RNTextInput,
    View,
  } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    FeatureScreen: (props: {
      children: ReactNode;
      footer?: ReactNode;
      isDirty?: boolean;
    }) => {
      mockFeatureScreenProps.push({ isDirty: props.isDirty });
      return React.createElement(View, null, props.children, props.footer);
    },
    Text: ({
      children,
      accessibilityLiveRegion,
      accessibilityRole,
    }: {
      children: ReactNode;
      accessibilityLiveRegion?: 'none' | 'polite' | 'assertive';
      accessibilityRole?: string;
    }) =>
      React.createElement(
        RNText,
        { accessibilityLiveRegion, accessibilityRole },
        children
      ),
    Button: ({
      title,
      onPress,
      disabled,
    }: {
      title: string;
      onPress?: () => void;
      disabled?: boolean;
    }) =>
      React.createElement(
        RNText,
        { accessibilityRole: 'button', disabled, onPress },
        title
      ),
    Card: ({ children }: { children: ReactNode }) =>
      React.createElement(View, null, children),
    EmptyState: ({ title, description }: { title: string; description?: string }) =>
      React.createElement(
        View,
        null,
        React.createElement(RNText, null, title),
        description ? React.createElement(RNText, null, description) : null
      ),
    Skeleton: () => React.createElement(View, { testID: 'skeleton' }),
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
    Pressable: ({
      children,
      onPress,
      accessibilityLabel,
      accessibilityHint,
      disabled,
    }: {
      children: ReactNode;
      onPress?: () => void;
      accessibilityLabel?: string;
      accessibilityHint?: string;
      disabled?: boolean;
    }) =>
      React.createElement(
        RNText,
        {
          accessibilityRole: 'button',
          accessibilityLabel,
          accessibilityHint,
          disabled,
          onPress,
        },
        children
      ),
    Sheet: ({ visible, children }: { visible: boolean; children: ReactNode }) =>
      visible ? React.createElement(View, null, children) : null,
    DatePickerSheet: ({
      visible,
      onSelect,
    }: {
      visible: boolean;
      onSelect: (iso: string) => void;
    }) =>
      visible
        ? React.createElement(
            View,
            null,
            React.createElement(
              RNText,
              {
                accessibilityRole: 'button',
                accessibilityLabel: 'Select 2027-12-31',
                onPress: () => onSelect('2027-12-31'),
              },
              'Select 2027-12-31'
            )
          )
        : null,
    useToast: () => ({ show: jest.fn() }),
  };
});

jest.mock('@davao-bank/shared', () => {
  const actual = jest.requireActual('@davao-bank/shared');
  return { ...actual, fetchMySavingsGoals: jest.fn() };
});

const mockedFetch = fetchMySavingsGoals as jest.Mock;

function makeGoal(overrides: Partial<SavingsGoal> = {}): SavingsGoal {
  const base = {
    id: 'goal-1',
    user_id: 'user-1',
    name: 'Emergency fund',
    target_amount_cents: 5_000_000,
    target_date: '2027-12-31',
    monthly_deposit_cents: 500_000,
    annual_rate_bps: 250,
    annual_rate_percent: 2.5,
    linked_account_id: null,
    linked_account_last4: null,
    linked_account_type: null,
    current_amount_cents: 0,
    months_to_target: 13,
    projected_interest_cents: 50_000,
    projected_amount_cents: 3_100_000,
    shortfall_cents: 1_900_000,
    progress_bps: 0,
    progress_percent: 0,
    on_track: false,
    estimated_months_to_goal: 17,
    projected_completion_date: '2028-04-30',
    projection: {
      as_of_date: '2026-11-26',
      interest_model: 'simple',
      annual_rate_bps: 250,
      annual_rate_percent: 2.5,
      current_amount_cents: 0,
      target_amount_cents: 5_000_000,
      monthly_deposit_cents: 500_000,
      months_to_target: 13,
      total_deposits_cents: 6_500_000,
      projected_interest_cents: 50_000,
      projected_amount_cents: 3_100_000,
      shortfall_cents: 1_900_000,
      progress_bps: 0,
      progress_percent: 0,
      on_track: false,
      estimated_months_to_goal: 17,
      projected_completion_date: '2028-04-30',
      schedule: [
        {
          month_index: 1,
          date: '2026-12-26',
          principal_cents: 500_000,
          cumulative_deposits_cents: 500_000,
          cumulative_interest_cents: 0,
          projected_balance_cents: 500_000,
        },
      ],
    },
    status: 'active',
    created_at: '2026-11-01T00:00:00Z',
    updated_at: '2026-11-01T00:00:00Z',
  } satisfies SavingsGoal;
  return { ...base, ...overrides };
}

describe('SavingsGoalsScreen', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    mockShowConfirmation.mockReset();
    mockFeatureScreenProps.length = 0;
    mockHideBalance = false;
  });

  it('shows empty state when there are no goals', async () => {
    mockedFetch.mockResolvedValue({ data: [], error: null });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getByText('No savings goals yet')).toBeTruthy();
    });
  });

  it('shows error state when fetch fails', async () => {
    mockedFetch.mockResolvedValue({ data: null, error: 'Failed to load' });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getByText('Savings goals unavailable')).toBeTruthy();
    });
  });

  it('shows planned progress instead of a permanent zero', async () => {
    mockedFetch.mockResolvedValue({ data: [makeGoal()], error: null });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getByText('Planned progress: 62% of target')).toBeTruthy();
    });
    const progress = screen.getByTestId('goal-progress');
    expect(progress.props.accessibilityLabel).toBe(
      'Planned progress: 62 percent of target'
    );
    expect(screen.queryByText('Progress: 0.00%')).toBeNull();
    expect(screen.queryByText('No monthly plan')).toBeNull();
  });

  it('speaks saved progress with the same wording shown on screen', async () => {
    mockedFetch.mockResolvedValue({
      data: [
        makeGoal({
          monthly_deposit_cents: 0,
          current_amount_cents: 2_500_000,
          projected_amount_cents: 2_500_000,
        }),
      ],
      error: null,
    });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getByText('Saved so far: 50% of target')).toBeTruthy();
    });
    expect(screen.getByTestId('goal-progress').props.accessibilityLabel).toBe(
      'Saved so far: 50 percent of target'
    );
  });

  it('says No monthly plan when there is no plan', async () => {
    mockedFetch.mockResolvedValue({
      data: [makeGoal({ monthly_deposit_cents: 0, projected_amount_cents: 0 })],
      error: null,
    });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getByText('No monthly plan')).toBeTruthy();
    });
    expect(screen.queryByTestId('goal-progress')).toBeNull();
  });

  it('masks goal amounts when balances are hidden', async () => {
    mockHideBalance = true;
    mockedFetch.mockResolvedValue({ data: [makeGoal()], error: null });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getAllByText('₱••••••').length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.queryByText('₱50,000.00')).toBeNull();
  });

  it('opens the date picker from the form and keeps the dirty guard active', async () => {
    mockedFetch.mockResolvedValue({ data: [], error: null });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => expect(screen.getByText('No savings goals yet')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Add savings goal' }));
    await waitFor(() => expect(mockFeatureScreenProps.at(-1)?.isDirty).toBe(true));
    expect(screen.getByLabelText('Target amount').props.maxFontSizeMultiplier).toBe(1.4);
    fireEvent.press(screen.getByRole('button', { name: 'Choose target date' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Select 2027-12-31' })).toBeTruthy()
    );
    fireEvent.press(screen.getByRole('button', { name: 'Select 2027-12-31' }));
    await waitFor(() => expect(screen.getByText('Dec 31, 2027')).toBeTruthy());
  });

  it('announces and links the target-date validation error', async () => {
    mockedFetch.mockResolvedValue({ data: [], error: null });
    await render(<SavingsGoalsScreen />);
    await waitFor(() => expect(screen.getByText('No savings goals yet')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Add savings goal' }));
    await waitFor(() => expect(mockFeatureScreenProps.at(-1)?.isDirty).toBe(true));
    await fireEvent.changeText(screen.getByLabelText('Goal name'), 'Emergency fund');
    await fireEvent.changeText(screen.getByLabelText('Target amount'), '50,000');
    await fireEvent.press(screen.getByRole('button', { name: 'Create goal' }));
    await waitFor(() =>
      expect(
        screen.getByText('Choose a target date.').props.accessibilityLiveRegion
      ).toBe('polite')
    );
    expect(
      screen.getByRole('button', { name: /Error: Choose a target date/ })
    ).toBeTruthy();
  });

  it('warns honestly that archived goals disappear', async () => {
    mockedFetch.mockResolvedValue({ data: [makeGoal()], error: null });
    await render(<SavingsGoalsScreen />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Archive goal Emergency fund' })
      ).toBeTruthy()
    );
    fireEvent.press(screen.getByRole('button', { name: 'Archive goal Emergency fund' }));
    expect(mockShowConfirmation).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('Archived goals are hidden from this list'),
      })
    );
  });

  it('opens goal details with the monthly schedule', async () => {
    mockedFetch.mockResolvedValue({ data: [makeGoal()], error: null });
    await render(<SavingsGoalsScreen />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'View details for Emergency fund' })
      ).toBeTruthy()
    );
    fireEvent.press(
      screen.getByRole('button', { name: 'View details for Emergency fund' })
    );
    await waitFor(() => expect(screen.getByText('Monthly schedule')).toBeTruthy());
    expect(screen.getByText('Month 1 · Dec 26, 2026')).toBeTruthy();
  });
});
