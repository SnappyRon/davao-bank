import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  colors,
  elevation,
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

const TEXT_SCALE = 1.4;

/** App-owned display for server-fetched cards. No card is interactive. */
export function BantayChatCards({ cards }: { cards: readonly BantayChatCard[] }) {
  const { hideBalance } = useSettings();
  const visible = cards.filter((card) => Boolean(card?.type));

  if (!visible.length) return null;

  return (
    <View style={styles.stack} testID="bantay-chat-cards">
      {visible.map((card, index) => {
        switch (card.type) {
          case 'balance': {
            const accounts = card.accounts ?? [];
            return (
              <Card
                key={`balance-${index}`}
                style={styles.card}
                accessibilityLabel={`Balance. ${accounts
                  .map(
                    (account) =>
                      `${account.label}, ${spokenAmount(account.balance_centavos, hideBalance)}`
                  )
                  .join('. ')}`}
              >
                <Text
                  variant="label"
                  color={colors.ink}
                  maxFontSizeMultiplier={TEXT_SCALE}
                >
                  Balance
                </Text>
                {accounts.map((account, accountIndex) => (
                  <View
                    key={`${account.label}-${accountIndex}`}
                    style={styles.row}
                    accessible={false}
                  >
                    <Text
                      variant="body"
                      color={colors.textSecondary}
                      style={styles.rowLabel}
                      maxFontSizeMultiplier={TEXT_SCALE}
                    >
                      {account.label}
                    </Text>
                    <AmountText
                      amountCentavos={account.balance_centavos}
                      hidden={hideBalance}
                      hiddenText="Hidden"
                      variant="bodyStrong"
                      showSign={false}
                    />
                  </View>
                ))}
              </Card>
            );
          }
          case 'recent_activity': {
            const items = card.items ?? [];
            return (
              <Card
                key={`activity-${index}`}
                style={styles.card}
                accessibilityLabel={`Recent activity. ${items
                  .map((item) => spokenActivity(item, hideBalance))
                  .join('. ')}`}
              >
                <Text
                  variant="label"
                  color={colors.ink}
                  maxFontSizeMultiplier={TEXT_SCALE}
                >
                  Recent activity
                </Text>
                {items.map((item, itemIndex) => (
                  <ActivityLine
                    key={`${item.title}-${itemIndex}`}
                    item={item}
                    hidden={hideBalance}
                  />
                ))}
              </Card>
            );
          }
          case 'monthly_spending': {
            const categories = card.categories ?? [];
            return (
              <Card
                key={`spending-${index}`}
                style={styles.card}
                accessibilityLabel={`Monthly spending${
                  card.month ? ` in ${card.month}` : ''
                }. ${categories
                  .map(
                    (category) =>
                      `${category.name}, ${spokenAmount(category.amount_centavos, hideBalance)}`
                  )
                  .join('. ')}`}
              >
                <Text
                  variant="label"
                  color={colors.ink}
                  maxFontSizeMultiplier={TEXT_SCALE}
                >
                  {card.month ? `Spending in ${card.month}` : 'Monthly spending'}
                </Text>
                {categories.map((category, categoryIndex) => (
                  <SpendingLine
                    key={`${category.name}-${categoryIndex}`}
                    category={category}
                    hidden={hideBalance}
                  />
                ))}
              </Card>
            );
          }
          case 'daily_limit':
            return (
              <Card
                key={`limit-${index}`}
                style={styles.card}
                accessibilityLabel={`Daily limit. Limit ${spokenAmount(
                  card.limit_centavos ?? 0,
                  hideBalance
                )}. Remaining today ${spokenAmount(
                  card.remaining_centavos ?? 0,
                  hideBalance
                )}.`}
              >
                <Text
                  variant="label"
                  color={colors.ink}
                  maxFontSizeMultiplier={TEXT_SCALE}
                >
                  Daily limit
                </Text>
                <Text
                  variant="caption"
                  color={colors.textSecondary}
                  maxFontSizeMultiplier={TEXT_SCALE}
                >
                  Remaining today
                </Text>
                <AmountText
                  amountCentavos={card.remaining_centavos ?? 0}
                  hidden={hideBalance}
                  hiddenText="Hidden"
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
                <View style={styles.row} accessible={false}>
                  <Text
                    variant="caption"
                    color={colors.textSecondary}
                    maxFontSizeMultiplier={TEXT_SCALE}
                  >
                    Limit
                  </Text>
                  <AmountText
                    amountCentavos={card.limit_centavos ?? 0}
                    hidden={hideBalance}
                    hiddenText="Hidden"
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
    item.direction === 'credit' ||
    item.direction === 'incoming' ||
    item.direction === 'in'
      ? 'incoming'
      : 'outgoing';
  return (
    <View style={styles.activityRow} accessible={false}>
      <View style={styles.activityMain}>
        <Text variant="bodyStrong" color={colors.ink} maxFontSizeMultiplier={TEXT_SCALE}>
          {item.title}
        </Text>
        <Text
          variant="caption"
          color={colors.textSecondary}
          maxFontSizeMultiplier={TEXT_SCALE}
        >
          {`${item.masked_counterparty} · ${formatWhen(item.occurred_at)}`}
        </Text>
      </View>
      <AmountText
        amountCentavos={item.amount_centavos}
        direction={direction}
        hidden={hidden}
        hiddenText="Hidden"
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
    <View style={styles.row} accessible={false}>
      <Text
        variant="body"
        color={colors.textSecondary}
        style={styles.rowLabel}
        maxFontSizeMultiplier={TEXT_SCALE}
      >
        {category.name}
      </Text>
      <AmountText
        amountCentavos={category.amount_centavos}
        hidden={hidden}
        hiddenText="Hidden"
        variant="bodyStrong"
        showSign={false}
      />
    </View>
  );
}

function spokenAmount(centavos: number, hidden: boolean): string {
  if (hidden) return 'Amount hidden';
  const sign = centavos < 0 ? 'minus ' : '';
  const pesos = Math.round(Math.abs(centavos) / 100).toLocaleString('en-US');
  return `${sign}${pesos} pesos`;
}

function spokenActivity(item: BantayChatActivityItem, hidden: boolean): string {
  const direction =
    item.direction === 'credit' || item.direction === 'incoming'
      ? 'incoming '
      : 'outgoing ';
  const meta = `${item.masked_counterparty} ${formatWhen(item.occurred_at)}`.trim();
  return `${item.title}, ${direction}${spokenAmount(
    item.amount_centavos,
    hidden
  )}${meta ? `, ${meta}` : ''}`;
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
    gap: spacing.md,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    ...elevation.card,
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
