import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';
import { typography, type AccountBalance } from '@davao-bank/shared';
import { HomeBalanceCard } from '../screens/home/HomeBalanceCard';

let mockWidth = 390;

// RN's index re-exports this module through a getter; mocking it avoids
// spreading the whole RN object (which touches unavailable native modules).
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));

function account(accountId: string, balance: number): AccountBalance {
  return {
    account_id: accountId,
    user_id: 'usr-1',
    account_number: accountId === 'acc-1' ? '1078958921' : '1078957943',
    type: accountId === 'acc-1' ? 'savings' : 'checking',
    currency: 'PHP',
    status: 'active',
    balance,
    ledger_entry_count: 1,
    last_activity_at: null,
  };
}

// ₱10,163,489.33 + ₱50,000.00: long enough to exercise wrapping on a narrow card.
const savings = account('acc-1', 1_016_348_933);
const checking = account('acc-2', 5_000_000);
const onPress = jest.fn();

function renderCard(
  overrides: Partial<React.ComponentProps<typeof HomeBalanceCard>> = {}
) {
  return render(
    <HomeBalanceCard
      loading={false}
      error={null}
      accounts={[savings, checking]}
      selectedAccount={savings}
      hideBalance={false}
      onOpenAccountPicker={onPress}
      onToggleHideBalance={onPress}
      onRetry={onPress}
      {...overrides}
    />
  );
}

describe('HomeBalanceCard all-accounts line', () => {
  it('renders the label and total as one accessible text run on the same typography', async () => {
    await renderCard();

    const line = screen.getByTestId('all-accounts-line');
    expect(screen.getByText('All accounts ₱10,213,489.33')).toBe(line);
    expect(screen.getAllByText(/^All accounts ₱/)).toHaveLength(1);

    const amount = within(line).getByText('₱10,213,489.33');
    expect(amount.props.numberOfLines).toBe(1);
    expect(amount.props.maxFontSizeMultiplier).toBe(1.4);
    expect(StyleSheet.flatten(amount.props.style).fontVariant).toEqual(['tabular-nums']);
    expect(StyleSheet.flatten(line.props.style).fontSize).toBe(typography.label.fontSize);
    expect(StyleSheet.flatten(amount.props.style).fontSize).toBe(
      typography.label.fontSize
    );
  });

  it('keeps the hidden total in the same text run with the hidden accessibility label', async () => {
    await renderCard({ hideBalance: true });

    const line = screen.getByTestId('all-accounts-line');
    expect(screen.getByText('All accounts ₱••••••')).toBe(line);
    expect(screen.getByLabelText('All accounts, amount hidden')).toBe(line);
    expect(within(line).getByText('₱••••••').props.maxFontSizeMultiplier).toBe(1.4);
  });

  it.each([360, 402, 440])(
    'keeps the total on one line and the parent wrappable at %d pt',
    async (width) => {
      mockWidth = width;
      await renderCard();

      const line = screen.getByTestId('all-accounts-line');
      const amount = within(line).getByText('₱10,213,489.33');
      expect(amount.props.numberOfLines).toBe(1);
      expect(amount.props.maxFontSizeMultiplier).toBe(1.4);
      expect(StyleSheet.flatten(line.props.style).numberOfLines).toBeUndefined();

      // The width switch still uses the spec's amount/display token pair.
      const expectedFontSize =
        width >= 400 ? typography.display.fontSize : typography.amount.fontSize;
      expect(
        StyleSheet.flatten(screen.getByText('₱10,163,489.33').props.style).fontSize
      ).toBe(expectedFontSize);
    }
  );
});
