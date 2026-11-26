import React from 'react';
import { View, StyleSheet } from 'react-native';
import { colors, radius, spacing, type FXRate } from '@davao-bank/shared';
import { Text } from '../../components/Text';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatFriendlyRateDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const [, , month, day] = match;
  return `${MONTHS_SHORT[Number(month) - 1]} ${Number(day)}`;
}

interface FXRatesHistoryProps {
  rates: FXRate[];
  baseCurrency: string;
}

export function FXRatesHistory({ rates, baseCurrency }: FXRatesHistoryProps) {
  const rows = rates.slice(-5).reverse();

  return (
    <View style={styles.historySection}>
      <Text variant="bodyStrong" color={colors.ink} style={{ marginBottom: spacing.sm }}>
        Recent rates
      </Text>

      <View style={styles.historyCard}>
        <View style={styles.historyHeaderRow}>
          <Text variant="caption" color={colors.textMuted} style={{ flex: 1 }}>
            Date
          </Text>
          <Text
            variant="caption"
            color={colors.textMuted}
            style={{ width: 100, textAlign: 'right' }}
          >
            Rate (PHP)
          </Text>
        </View>

        {rows.map((r, index) => (
          <View
            key={r.rate_date}
            style={[styles.historyRow, index > 0 && styles.historyBorder]}
          >
            <Text variant="body" color={colors.ink} style={{ flex: 1 }}>
              {formatFriendlyRateDate(r.rate_date)}
            </Text>
            <Text
              variant="bodyStrong"
              color={colors.ink}
              style={{ width: 100, textAlign: 'right' }}
            >
              ₱
              {Number(r.rate).toLocaleString('en-PH', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </Text>
          </View>
        ))}
        {rates.length > 5 ? (
          <Text variant="caption" color={colors.textMuted} style={styles.moreText}>
            Showing latest 5 rates.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  historySection: {
    marginTop: spacing.md,
  },
  historyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  historyHeaderRow: {
    flexDirection: 'row',
    paddingBottom: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  historyRow: {
    flexDirection: 'row',
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  historyBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  moreText: {
    marginTop: spacing.sm,
  },
});
