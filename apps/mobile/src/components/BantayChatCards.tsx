import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  colors,
  radius,
  spacing,
  type BantayChatActivityItem,
  type BantayChatCard,
  type BantayChatSpendingCategory,
} from '@davao-bank/shared';
import { useSettings } from '../context/SettingsContext';
import { AmountText } from './AmountText';
import { Card } from './Card';
import { Text } from './Text';

/** App-owned display for server-fetched cards. No card is interactive. */
export function BantayChatCards({ cards }: { cards: readonly BantayChatCard[] }) {
  const { hideBalance } = useSettings();
  const visible = cards.filter((card) => Boolean(card?.type));

  if (!visible.length) return null;

  return (
    <View style={styles.stack} testID="bantay-chat-cards">
      {visible.map((card, index) => {
        switch (card.type) {
          case 'balance':
            return (
              <Card
                key={`balance-${index}`}
                style={styles.card}
                accessibilityLabel="Balances"
              >
                <Text variant="label" color={colors.ink}>
                  Balances
                </Text>
                {card.accounts?.map((account, accountIndex) => (
                  <View
                    key={`${account.label}-${accountIndex}`}
                    style={styles.row}
                    accessibilityLabel={`${account.label} balance`}
                  >
                    <Text
                      variant="body"
                      color={colors.textSecondary}
                      style={styles.rowLabel}
                    >
                      {account.label}
                    </Text>
                    <AmountText
                      amountCentavos={account.balance_centavos}
                      hidden={hideBalance}
                      variant="bodyStrong"
                      showSign={false}
                    />
                  </View>
                ))}
              </Card>
            );
          case 'recent_activity':
            return (
              <Card
                key={`activity-${index}`}
                style={styles.card}
                accessibilityLabel="Recent activity"
              >
                <Text variant="label" color={colors.ink}>
                  Recent activity
                </Text>
                {card.items?.map((item, itemIndex) => (
                  <ActivityLine
                    key={`${item.title}-${itemIndex}`}
                    item={item}
                    hidden={hideBalance}
                  />
                ))}
              </Card>
            );
          case 'monthly_spending':
            return (
              <Card
                key={`spending-${index}`}
                style={styles.card}
                accessibilityLabel="Monthly spending"
              >
                <Text variant="label" color={colors.ink}>
                  {card.month ? `Spending in ${card.month}` : 'Monthly spending'}
                </Text>
                {card.categories?.map((category, categoryIndex) => (
                  <SpendingLine
                    key={`${category.name}-${categoryIndex}`}
                    category={category}
                    hidden={hideBalance}
                  />
                ))}
              </Card>
            );
          case 'daily_limit':
            return (
              <Card
                key={`limit-${index}`}
                style={styles.card}
                accessibilityLabel="Daily limit"
              >
                <Text variant="label" color={colors.ink}>
                  Daily limit
                </Text>
                <Text variant="caption" color={colors.textSecondary}>
                  Remaining today
                </Text>
                <AmountText
                  amountCentavos={card.remaining_centavos ?? 0}
                  hidden={hideBalance}
                  variant="h2"
                  showSign={false}
                />
                <View style={styles.meterTrack} accessible={false}>
                  {!hideBalance && (card.limit_centavos ?? 0) > 0 ? (
                    <View
                      style={[
                        styles.meterFill,
                        {
                          width: `${usedPercent(
                            card.limit_centavos,
                            card.remaining_centavos
                          )}%`,
                        },
                      ]}
                    />
                  ) : null}
                </View>
                <View style={styles.row}>
                  <Text variant="caption" color={colors.textSecondary}>
                    Limit
                  </Text>
                  <AmountText
                    amountCentavos={card.limit_centavos ?? 0}
                    hidden={hideBalance}
                    variant="caption"
                    showSign={false}
                  />
                </View>
              </Card>
            );
          default:
            // Unknown card types are deliberately not rendered.
            return null;
        }
      })}
    </View>
  );
}

function ActivityLine({
  item,
  hidden,
}: {
  item: BantayChatActivityItem;
  hidden: boolean;
}) {
  const direction =
    item.direction === 'credit' || item.direction === 'incoming'
      ? 'incoming'
      : 'outgoing';
  return (
    <View style={styles.activityRow}>
      <View style={styles.activityMain}>
        <Text variant="bodyStrong" color={colors.ink} numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {`${item.masked_counterparty} · ${formatWhen(item.occurred_at)}`}
        </Text>
      </View>
      <AmountText
        amountCentavos={item.amount_centavos}
        direction={direction}
        hidden={hidden}
        variant="bodyStrong"
      />
    </View>
  );
}

function SpendingLine({
  category,
  hidden,
}: {
  category: BantayChatSpendingCategory;
  hidden: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text variant="body" color={colors.textSecondary} style={styles.rowLabel}>
        {category.name}
      </Text>
      <AmountText
        amountCentavos={category.amount_centavos}
        hidden={hidden}
        variant="bodyStrong"
        showSign={false}
      />
    </View>
  );
}

function usedPercent(limit: number | undefined, remaining: number | undefined): number {
  const safeLimit = limit ?? 0;
  if (safeLimit <= 0) return 0;
  const safeRemaining = remaining ?? 0;
  return Math.min(
    100,
    Math.max(0, Math.round(((safeLimit - safeRemaining) / safeLimit) * 100))
  );
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.sm,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.md,
  },
  row: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  rowLabel: {
    flexShrink: 1,
  },
  activityRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  activityMain: {
    flex: 1,
    gap: 2,
  },
  meterTrack: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceSubtle,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
});
