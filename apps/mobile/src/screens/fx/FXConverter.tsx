import React, {
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, ScrollView, TextInput, View, StyleSheet } from 'react-native';
import { AlertCircle, ArrowDownUp } from 'lucide-react-native';
import {
  colors,
  radius,
  spacing,
  size,
  typography,
  type FXPair,
  formatFXAmount,
  convertFXAmount,
} from '@davao-bank/shared';
import { Text } from '../../components/Text';
import { Card } from '../../components/Card';
import { Pressable } from '../../components/Pressable';
import { Skeleton } from '../../components/Skeleton';
import { EmptyState } from '../../components/EmptyState';
export interface FXConverterRef {
  focus: () => void;
}

const MONTHS = [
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

/** "2026-11-20" → "Nov 20". */
function formatRateDate(isoDate: string | null): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const [, , month, day] = match;
  return `${MONTHS[Number(month) - 1]} ${Number(day)}`;
}

/** "1,000.00" → 100000 centavos; caps at 2 decimals; non-numeric → 0. */
function parseAmountMinor(text: string): number {
  const cleaned = text.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const parts = cleaned.split('.');
  if (parts.length > 2) {
    parts[1] = parts[1].slice(0, 2);
  }
  const value = Number(parts.join('.'));
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 100);
}

/** "1000.00" → "1,000.00", at most 2 decimals. */
function groupAmount(text: string): string {
  const cleaned = text.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const parts = cleaned.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (parts.length > 2) {
    return `${parts[0]}.${parts[1].slice(0, 2)}`;
  }
  if (parts.length === 2) {
    return `${parts[0]}.${parts[1].slice(0, 2)}`;
  }
  return parts[0];
}

type Direction = 'PHP_TO_FX' | 'FX_TO_PHP';

interface FXConverterProps {
  pair: FXPair;
  rate: number | null;
  rateDate: string | null;
  stale: boolean;
  loading: boolean;
}

const FXConverter = React.forwardRef<FXConverterRef, FXConverterProps>(
  function FXConverter({ pair, rate, rateDate, stale, loading }: FXConverterProps, ref) {
    const [amount, setAmount] = useState('');
    const [direction, setDirection] = useState<Direction>('PHP_TO_FX');
    const inputRef = useRef<any>(null);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          inputRef.current?.focus();
        },
      }),
      []
    );

    const base = pair.split('/')[0];
    const isPhpToFx = direction === 'PHP_TO_FX';
    const inputCurrency = isPhpToFx ? 'PHP' : base;
    const outputCurrency = isPhpToFx ? base : 'PHP';
    const inputPrefix = isPhpToFx ? '₱' : `${base} `;
    const outputPrefix = isPhpToFx ? `${base} ` : '₱';
    const inputLabel = isPhpToFx ? 'You send ₱' : `You send ${base}`;
    const outputLabel = isPhpToFx ? `You get ${base}` : 'You get ₱';

    const conversion = useMemo(() => {
      if (!amount || !rate) return null;
      const amountMinor = parseAmountMinor(amount);
      if (amountMinor === 0) return null;
      return convertFXAmount(amountMinor, rate, direction, rateDate ?? '');
    }, [amount, rate, direction, rateDate]);

    const convertedAmount = conversion
      ? formatFXAmount(conversion.resultMinor, outputCurrency)
      : null;

    const rateDisplay2dp =
      rate != null
        ? Number(rate).toLocaleString('en-PH', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        : '';

    const announceStale = useCallback(() => {
      if (stale && rateDate) {
        AccessibilityInfo.announceForAccessibility(
          `Stale rate. Rate last updated ${formatRateDate(rateDate)}. Conversion is indicative only.`
        );
      }
    }, [stale, rateDate]);

    useMemo(() => {
      announceStale();
    }, [announceStale]);

    const quickAmounts = [100, 500, 1000, 5000];

    return (
      <Card variant="default" style={styles.card}>
        {loading ? (
          <View style={styles.skeletonWrapper}>
            <Skeleton width={220} height={52} style={styles.skeletonInput} />
            <Skeleton width="40%" height={32} style={styles.skeletonResult} />
            <Skeleton width="30%" height={24} style={styles.skeletonCaption} />
          </View>
        ) : rate === null ? (
          <EmptyState
            title="Rate unavailable"
            description={`No reference rate for ${pair} right now. Try again later.`}
            actionTitle="Try again"
            onAction={() => {
              // No-op placeholder: the screen reloads rates on pair change.
            }}
            scrollable={false}
            illustrationTestID="fx-rate-unavailable"
          />
        ) : (
          <>
            <Text
              variant="label"
              color={colors.textSecondary}
              style={styles.inputLabel}
              maxFontSizeMultiplier={1.4}
            >
              You send
            </Text>
            <View style={styles.inputRow}>
              <Text
                variant="amount"
                color={colors.ink}
                style={styles.inputPrefix}
                maxFontSizeMultiplier={1.4}
              >
                {isPhpToFx ? '₱' : `${base} `}
              </Text>
              <TextInput
                ref={inputRef}
                value={amount}
                onChangeText={(text) => setAmount(groupAmount(text))}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.textMuted}
                style={styles.textInput}
                accessibilityLabel={inputLabel}
                accessibilityHint="Enter the amount to convert (up to 2 decimal places)"
                maxFontSizeMultiplier={1.4}
              />
            </View>
            <Text
              variant="caption"
              color={colors.textMuted}
              style={styles.helperText}
              maxFontSizeMultiplier={1.4}
            >
              Up to 2 decimal places.
            </Text>

            <View style={styles.swapRow}>
              <View style={styles.swapLine} />
              <Pressable
                onPress={() => setDirection(isPhpToFx ? 'FX_TO_PHP' : 'PHP_TO_FX')}
                accessibilityRole="button"
                accessibilityLabel={
                  isPhpToFx ? `Switch to send ${base}` : 'Switch to send PHP'
                }
                style={styles.swapButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <ArrowDownUp size={20} color={colors.primary} />
              </Pressable>
              <View style={styles.swapLine} />
            </View>

            <Text
              variant="label"
              color={colors.textSecondary}
              style={styles.inputLabel}
              maxFontSizeMultiplier={1.4}
            >
              {outputLabel}
            </Text>
            <View style={[styles.inputRow, styles.outputRow]}>
              <Text
                variant="amount"
                color={colors.ink}
                style={styles.inputPrefix}
                maxFontSizeMultiplier={1.4}
              >
                {outputPrefix}
              </Text>
              <Text
                variant="amount"
                color={colors.textSecondary}
                style={styles.outputText}
              >
                {convertedAmount != null
                  ? Number(convertedAmount).toLocaleString('en-PH', {
                      minimumFractionDigits: outputCurrency === 'JPY' ? 0 : 2,
                      maximumFractionDigits: outputCurrency === 'JPY' ? 0 : 2,
                    })
                  : '—'}
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickRow}
            >
              {quickAmounts.map((qa) => (
                <Pressable
                  key={qa}
                  onPress={() => setAmount(groupAmount(String(qa)))}
                  style={styles.quickChip}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${qa} ${isPhpToFx ? 'PHP' : base}`}
                  hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                >
                  <Text variant="label" color={colors.ink} maxFontSizeMultiplier={1.4}>
                    {isPhpToFx
                      ? `₱${qa.toLocaleString('en-PH')}`
                      : `${base} ${qa.toLocaleString('en-PH')}`}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text
              variant="caption"
              color={colors.textMuted}
              style={styles.footnoteText}
              maxFontSizeMultiplier={1.4}
            >
              Reference rate · {formatRateDate(rateDate)} · 1 {base} = ₱{rateDisplay2dp}
            </Text>

            {stale && rateDate && (
              <View
                style={styles.staleNotice}
                accessible={true}
                accessibilityRole="alert"
                accessibilityLabel={`Stale rate. Rate last updated ${formatRateDate(rateDate)}. Conversion is indicative only.`}
              >
                <AlertCircle size={16} color={colors.orangeText} />
                <Text
                  variant="caption"
                  color={colors.orangeText}
                  style={styles.staleNoticeText}
                >
                  Rate last updated {formatRateDate(rateDate)} — conversion is indicative
                  only.
                </Text>
              </View>
            )}
          </>
        )}
      </Card>
    );
  }
);

FXConverter.displayName = 'FXConverter';

export { FXConverter };

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    marginTop: spacing.sm,
  },
  skeletonWrapper: {
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  skeletonInput: {
    width: 220,
    height: 52,
    borderRadius: radius.md,
  },
  skeletonResult: {
    height: 32,
    borderRadius: radius.md,
  },
  skeletonCaption: {
    height: 24,
    borderRadius: radius.sm,
  },
  inputLabel: {
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    minHeight: size.control,
    paddingHorizontal: spacing.base,
  },
  outputRow: {
    backgroundColor: colors.surfaceSubtle,
  },
  inputPrefix: {
    marginRight: spacing.xs,
  },
  textInput: {
    flex: 1,
    fontSize: typography.amount.fontSize,
    lineHeight: typography.amount.lineHeight,
    fontFamily: typography.amount.fontFamily,
    color: colors.ink,
    padding: 0,
  },
  outputText: {
    flex: 1,
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.sm,
  },
  swapLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  swapButton: {
    marginHorizontal: spacing.sm,
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  helperText: {
    marginTop: spacing.xs,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingRight: spacing.sm,
  },
  quickChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    minHeight: size.touch,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footnoteText: {
    marginTop: spacing.md,
  },
  staleNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.tintOrange,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.md,
  },
  staleNoticeText: {
    marginLeft: spacing.xs,
    flex: 1,
  },
});
