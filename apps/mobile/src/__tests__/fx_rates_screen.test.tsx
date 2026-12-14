import React from 'react';
import { render, screen, waitFor } from '@testing-library/react-native';
import { FXRatesScreen } from '../screens/FXRatesScreen';

const mockNavigate = jest.fn();
let mockFocusCallback: (() => void) | null = null;

jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate, setParams: jest.fn() }),
    useRoute: () => ({ params: { mode: 'convert' } }),
    usePreventRemove: jest.fn(),
    useFocusEffect: (callback: () => void) => {
      mockFocusCallback = callback;
      useEffect(() => callback(), [callback]);
    },
    useIsFocused: () => true,
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: () => null,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('expo-blur', () => ({ BlurView: () => null }));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            order: () =>
              Promise.resolve({
                data: [
                  {
                    rate: 58.95,
                    rate_date: '2026-11-20',
                    base: 'USD',
                    quote: 'PHP',
                  },
                ],
                error: null,
              }),
          }),
        }),
      }),
    }),
  },
}));

declare const global: { IS_REACT_ACT_ENVIRONMENT?: boolean };
global.IS_REACT_ACT_ENVIRONMENT = true;

describe('FXRatesScreen — converter always visible', () => {
  it('shows the converter when rendered', async () => {
    await render(<FXRatesScreen />);
    await waitFor(() => expect(screen.getByLabelText('You send ₱')).toBeTruthy());
  });

  it('exposes period chips with accessible labels and selected state', async () => {
    await render(<FXRatesScreen />);
    await waitFor(() => expect(screen.getByLabelText('1M')).toBeTruthy());
    expect(
      screen.getByRole('button', { name: '1M' }).props.accessibilityState?.selected
    ).toBe(true);
    expect(
      screen.getByRole('button', { name: '1W' }).props.accessibilityState?.selected
    ).toBe(false);
    expect(screen.getByRole('button', { name: '3M' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '1Y' })).toBeTruthy();
  });
});
