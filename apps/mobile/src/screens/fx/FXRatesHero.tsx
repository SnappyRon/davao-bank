import React from 'react';
import { View, StyleSheet } from 'react-native';
import { TrendingUp, TrendingDown, Globe } from 'lucide-react-native';
import {
  colors,
  radius,
  size,
  spacing,
  type FXPair,
  type FXPeriod,
  type FXSummary,
  typography,
} from '@davao-bank/shared';
import { Text } from '../../components/Text';
import { Badge } from '../../components/Badge';
import { Skeleton } from '../../components/Skeleton';
import { EmptyState } from '../../components/EmptyState';
import { Pressable } from '../../components/Pressable';
import { MASCOT_EMPTY } from '../../assets/illustrations';
import type { ChartPoint } from './FXRatesChart';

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

function formatFriendlyChartDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const [, , month, day] = match;
  return `${MONTHS_SHORT[Number(month) - 1]} ${Number(day)}`;
}

export const PAIR_OPTIONS: { pair: FXPair; base: string; label: string }[] = [
  { pair: 'USD/PHP', base: 'USD', label: 'USD / PHP' },
  { pair: 'EUR/PHP', base: 'EUR', label: 'EUR / PHP' },
  { pair: 'JPY/PHP', base: 'JPY', label: 'JPY / PHP' },
];

export const PERIOD_OPTIONS: { period: FXPeriod; label: string }[] = [
  { period: '1W', label: '1W' },
  { period: '1M', label: '1M' },
  { period: '3M', label: '3M' },
  { period: '1Y', label: '1Y' },
];

interface FXRatesHeroProps {
  selectedPair: FXPair;
  selectedPeriod: FXPeriod;
  onSelectPair: (pair: FXPair) => void;
  onSelectPeriod: (period: FXPeriod) => void;
  loading: boolean;
  summary: FXSummary | null;
  activePoint: ChartPoint | null;
  baseCurrency: string;
  pairLabel: string;
}

export function FXRatesHero({
  selectedPair,
  selectedPeriod,
  onSelectPair,
  onSelectPeriod,
  loading,
  summary,
  activePoint,
  baseCurrency,
  pairLabel,
}: FXRatesHeroProps) {
  return (
    <>
      {/* Currency Pair Selector Chips */}
      <View style={styles.pairSelectorContainer}>
        {PAIR_OPTIONS.map((item) => {
          const isSelected = selectedPair === item.pair;
          return (
            <Pressable
              key={item.pair}
              style={[
                styles.pairChip,
                isSelected ? styles.pairChipSelected : styles.pairChipUnselected,
              ]}
              onPress={() => onSelectPair(item.pair)}
              feedbackType="scale"
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={item.label}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text
                variant="label"
                color={isSelected ? colors.textInverse : colors.ink}
                style={{
                  fontFamily: isSelected
                    ? typography.fonts.bold
                    : typography.fonts.semiBold,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Rate Display Hero */}
      {loading ? (
        <View style={styles.heroSkeleton}>
          <Skeleton width={120} height={20} style={{ marginBottom: 8 }} />
          <Skeleton width={200} height={40} style={{ marginBottom: 8 }} />
          <Skeleton width={160} height={18} />
        </View>
      ) : summary ? (
        <View style={styles.rateHero}>
          <Text
            variant="caption"
            color={colors.textSecondary}
            maxFontSizeMultiplier={1.4}
          >
            {pairLabel.replace(' / ', '/')} rate
          </Text>
          <View style={styles.rateRow}>
            <Text variant="amount" color={colors.ink} tabularNums>
              ₱
              {Number(activePoint ? activePoint.rate : summary.latestRate).toLocaleString(
                'en-PH',
                {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }
              )}
            </Text>
            {summary.direction !== 'flat' && (
              <Badge
                label={`${summary.changeValue > 0 ? '+' : summary.changeValue < 0 ? '−' : '±'}${Math.abs(summary.changeValue).toFixed(2)} (${summary.changeValue > 0 ? '+' : summary.changeValue < 0 ? '−' : '±'}${Math.abs(summary.changePercent).toFixed(2)}%)`}
                variant={summary.direction === 'up' ? 'success' : 'danger'}
                icon={
                  summary.direction === 'up' ? (
                    <TrendingUp size={12} color={colors.green} />
                  ) : (
                    <TrendingDown size={12} color={colors.red} />
                  )
                }
                style={{ marginLeft: spacing.sm }}
              />
            )}
          </View>

          <Text variant="caption" color={colors.textMuted} maxFontSizeMultiplier={1.4}>
            {activePoint
              ? formatFriendlyChartDate(activePoint.date)
              : formatFriendlyChartDate(summary.rateDate)}
          </Text>
        </View>
      ) : (
        <EmptyState
          title="No rate data available"
          description="European Central Bank reference rates could not be retrieved at this time."
          illustration={MASCOT_EMPTY}
          illustrationTestID="fx-empty-mascot"
          icon={<Globe size={40} color={colors.textMuted} />}
          scrollable={false}
        />
      )}

      {/* Period Chips (1W, 1M, 3M, 1Y) — strictly NO 1D */}
      <View style={styles.periodRow}>
        {PERIOD_OPTIONS.map((item) => {
          const isSelected = selectedPeriod === item.period;
          return (
            <Pressable
              key={item.period}
              style={[
                styles.periodChip,
                isSelected ? styles.periodChipSelected : styles.periodChipUnselected,
              ]}
              onPress={() => onSelectPeriod(item.period)}
              feedbackType="scale"
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={item.label}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text
                variant="label"
                color={isSelected ? colors.primary : colors.textSecondary}
                style={{
                  fontFamily: isSelected
                    ? typography.fonts.bold
                    : typography.fonts.medium,
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.intradayRow}>
        <Text
          variant="caption"
          color={colors.textMuted}
          style={styles.intradayNote}
          maxFontSizeMultiplier={1.4}
        >
          Daily rates only.
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  pairSelectorContainer: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  pairChip: {
    flex: 1,
    minHeight: size.touch,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  pairChipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pairChipUnselected: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  heroSkeleton: {
    paddingVertical: spacing.md,
  },
  rateHero: {
    marginBottom: spacing.lg,
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.xs,
  },
  periodRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  periodChip: {
    flex: 1,
    minHeight: size.touch,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  periodChipSelected: {
    backgroundColor: colors.primaryTint,
    borderColor: colors.primary,
  },
  periodChipUnselected: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  intradayRow: {
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  intradayNote: {
    fontSize: 11,
    fontStyle: 'italic',
  },
});
