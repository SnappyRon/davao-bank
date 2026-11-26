import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { fetchMySavingsGoals } from '@davao-bank/shared';
import { SavingsGoalsScreen } from '../screens/SavingsGoalsScreen';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useFocusEffect: (cb: () => void) => cb(),
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error', Warning: 'warning' },
}));

jest.mock('../lib/supabase', () => ({ supabase: {} }));

jest.mock('../hooks/useConfirmSheet', () => ({
  useConfirmSheet: () => ({ showConfirmation: jest.fn(), confirmSheet: null }),
}));

jest.mock('../components', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Text: RNText, View } = require('react-native');
  return {
    FeatureScreen: ({
      children,
      footer,
    }: {
      children: React.ReactNode;
      footer?: React.ReactNode;
    }) => (
      <View>
        {children}
        {footer}
      </View>
    ),
    Text: ({ children }: { children: React.ReactNode }) => <RNText>{children}</RNText>,
    Button: ({ title, onPress }: { title: string; onPress?: () => void }) => (
      <RNText accessibilityRole="button" onPress={onPress}>
        {title}
      </RNText>
    ),
    Card: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    EmptyState: ({ title, description }: { title: string; description?: string }) => (
      <View>
        <RNText>{title}</RNText>
        {description ? <RNText>{description}</RNText> : null}
      </View>
    ),
    Skeleton: () => <View testID="skeleton" />,
    Pressable: ({
      children,
      onPress,
      accessibilityLabel,
    }: {
      children: React.ReactNode;
      onPress?: () => void;
      accessibilityLabel?: string;
    }) => (
      <RNText
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
      >
        {children}
      </RNText>
    ),
    useToast: () => ({ show: jest.fn() }),
  };
});

jest.mock('@davao-bank/shared', () => {
  const actual = jest.requireActual('@davao-bank/shared');
  return {
    ...actual,
    fetchMySavingsGoals: jest.fn(),
  };
});

const mockedFetch = fetchMySavingsGoals as jest.Mock;

describe('SavingsGoalsScreen', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it('shows empty state when there are no goals', async () => {
    mockedFetch.mockResolvedValue({ data: [], error: null });
    render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getByText('No savings goals yet')).toBeTruthy();
    });
  });

  it('shows error state when fetch fails', async () => {
    mockedFetch.mockResolvedValue({ data: null, error: 'Failed to load' });
    render(<SavingsGoalsScreen />);
    await waitFor(() => {
      expect(screen.getByText('Savings goals unavailable')).toBeTruthy();
    });
  });
});
