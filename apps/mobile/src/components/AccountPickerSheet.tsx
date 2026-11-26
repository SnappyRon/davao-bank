import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Check, CreditCard, Wallet } from 'lucide-react-native';
import {
  colors,
  formatCentavosToPHP,
  size,
  spacing,
  type AccountBalance,
} from '@davao-bank/shared';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { AmountText } from './AmountText';
import { Pressable } from './Pressable';
import { LIST_ICON_SIZE, groupedListStyles } from './GroupedList';

/** 40 pt icon disc; hairlines inset 72 from the shared list metrics. */
const ICON_SIZE = LIST_ICON_SIZE;

/**
 * Accounts are always written "Savings •• 8921": the type from the account in
 * sentence case, then the last 4 digits.
 */
export function formatAccountLabel(
  account: Pick<AccountBalance, 'type' | 'account_number'>
) {
  const rawType = account.type ? String(account.type) : 'account';
  const typeLabel =
    rawType.charAt(0).toLocaleUpperCase() + rawType.slice(1).toLowerCase();
  const last4 = account.account_number ? account.account_number.slice(-4) : '••••';
  return `${typeLabel} •• ${last4}`;
}

export interface AccountListProps {
  accounts: AccountBalance[];
  selectedAccountId: string | null;
  hideBalance: boolean;
  onSelect: (accountId: string) => void;
}

/** One grouped card of accounts ("Savings •• 8921" + balance), selected one checked. */
export function AccountList({
  accounts,
  selectedAccountId,
  hideBalance,
  onSelect,
}: AccountListProps) {
  return (
    <View style={groupedListStyles.group}>
      {accounts.map((account, index) => {
        const label = formatAccountLabel(account);
        const selected = account.account_id === selectedAccountId;
        const balanceLabel = hideBalance
          ? 'amount hidden'
          : formatCentavosToPHP(account.balance);
        return (
          <Pressable
            key={account.account_id}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${balanceLabel}`}
            accessibilityState={{ selected }}
            feedbackType="highlight"
            onPress={() => onSelect(account.account_id)}
            style={groupedListStyles.row}
          >
            <View style={[groupedListStyles.disc, selected && styles.discSelected]}>
              <Wallet
                size={ICON_SIZE}
                color={selected ? colors.textInverse : colors.primary}
              />
            </View>
            <View style={styles.rowText}>
              <Text variant="bodyStrong" color={colors.ink} numberOfLines={1}>
                {label}
              </Text>
              <AmountText
                amountCentavos={account.balance}
                hidden={hideBalance}
                variant="caption"
                color={colors.textSecondary}
                showSign={false}
                maxFontSizeMultiplier={1.4}
              />
            </View>
            <View style={styles.check}>
              {selected ? <Check size={ICON_SIZE} color={colors.primary} /> : null}
            </View>
            {index < accounts.length - 1 ? (
              <View style={groupedListStyles.hairlineAbsolute} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export interface AccountPickerSheetProps {
  visible: boolean;
  accounts: AccountBalance[];
  selectedAccountId: string | null;
  hideBalance: boolean;
  onSelect: (accountId: string) => void;
  onClose: () => void;
  title?: string;
  /** Keeps the sheet honest while the account hook is still loading. */
  loading?: boolean;
  /** Optional non-account jump target, e.g. the credit card in a long carousel. */
  creditCard?: { label: string; selected: boolean } | null;
  onSelectCreditCard?: () => void;
}

export function AccountPickerSheet({
  visible,
  accounts,
  selectedAccountId,
  hideBalance,
  onSelect,
  onClose,
  title = 'Choose account',
  loading = false,
  creditCard = null,
  onSelectCreditCard,
}: AccountPickerSheetProps) {
  const empty = accounts.length === 0 && !creditCard;
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {loading && empty ? (
        <View
          testID="account-picker-loading"
          accessible
          accessibilityRole="text"
          style={styles.messageGroup}
        >
          <Text variant="body" color={colors.textSecondary}>
            Loading accounts…
          </Text>
        </View>
      ) : empty ? (
        <View testID="account-picker-empty" style={styles.messageGroup}>
          <Text variant="body" color={colors.textSecondary}>
            No accounts available for your cards.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close account picker"
            onPress={onClose}
            style={styles.closeButton}
          >
            <Text variant="bodyStrong" color={colors.primary}>
              Close
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          {accounts.length > 0 ? (
            <AccountList
              accounts={accounts}
              selectedAccountId={selectedAccountId}
              hideBalance={hideBalance}
              onSelect={onSelect}
            />
          ) : null}
          {creditCard && onSelectCreditCard ? (
            <View style={styles.creditGroup}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${creditCard.label}${creditCard.selected ? ', selected' : ''}`}
                accessibilityState={{ selected: creditCard.selected }}
                testID="account-picker-credit-card"
                feedbackType="highlight"
                onPress={onSelectCreditCard}
                style={groupedListStyles.row}
              >
                <View
                  style={[
                    groupedListStyles.disc,
                    creditCard.selected && styles.discSelected,
                  ]}
                >
                  <CreditCard
                    size={ICON_SIZE}
                    color={creditCard.selected ? colors.textInverse : colors.primary}
                  />
                </View>
                <View style={styles.rowText}>
                  <Text variant="bodyStrong" color={colors.ink} numberOfLines={1}>
                    {creditCard.label}
                  </Text>
                </View>
                <View style={styles.check}>
                  {creditCard.selected ? (
                    <Check size={ICON_SIZE} color={colors.primary} />
                  ) : null}
                </View>
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  discSelected: {
    backgroundColor: colors.primary,
  },
  messageGroup: {
    ...groupedListStyles.group,
    padding: spacing.lg,
    gap: spacing.md,
  },
  closeButton: {
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditGroup: {
    ...groupedListStyles.group,
    marginTop: spacing.sm,
  },
  rowText: {
    flex: 1,
  },
  check: {
    width: ICON_SIZE,
    alignItems: 'flex-end',
  },
});
