import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Check, Landmark } from 'lucide-react-native';
import {
  colors,
  spacing,
  radius,
  typography,
  phpToCentavos,
  quoteTimeDeposit,
  toSavingsGoalErrorMessage,
  TIME_DEPOSIT_TERMS,
  MIN_TIME_DEPOSIT_CENTS,
  MAX_TIME_DEPOSIT_CENTS,
  type TimeDepositQuote,
  type TimeDepositTermDays,
} from '@davao-bank/shared';
import { supabase } from '../lib/supabase';
import { reportNetworkResult } from '../lib/networkStatus';
import { useSettings } from '../context/SettingsContext';
import { MASCOT_EMPTY, MASCOT_ERROR } from '../assets/illustrations';
import { formatPlainDate } from '../utils/moneyFlow';
import {
  AmountText,
  Card,
  Chip,
  EmptyState,
  FeatureScreen,
  GroupedList,
  ListHairline,
  Pressable,
  Skeleton,
  Text,
  TextField,
  groupedListStyles,
  LIST_ICON_SIZE,
} from '../components';

const QUOTE_DEBOUNCE_MS = 300;

const PRESET_PRINCIPALS = [
  { label: '₱10,000', text: '10,000' },
  { label: '₱50,000', text: '50,000' },
  { label: '₱100,000', text: '100,000' },
  { label: '₱500,000', text: '500,000' },
] as const;

function formatPrincipalInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const [whole, ...decimals] = cleaned.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimals.length > 0 ? `${grouped}.${decimals.join('').slice(0, 2)}` : grouped;
}

export function TimeDepositPlannerContent() {
  const { hideBalance } = useSettings();
  const [amountText, setAmountText] = useState('50,000');
  const [selectedTerm, setSelectedTerm] = useState<TimeDepositTermDays>(90);
  const [quotes, setQuotes] = useState<TimeDepositQuote[]>([]);
  const [loading, setLoading] = useState(true);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [debouncedCents, setDebouncedCents] = useState(() => phpToCentavos('50,000'));

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const hasQuotesRef = useRef(false);
  const latestCentsRef = useRef(debouncedCents);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const principalCents = phpToCentavos(amountText);
  const hasAmount = amountText.trim().length > 0;
  const validationError =
    hasAmount &&
    (principalCents < MIN_TIME_DEPOSIT_CENTS || principalCents > MAX_TIME_DEPOSIT_CENTS)
      ? 'Enter an amount from ₱1,000.00 to ₱100,000,000.00.'
      : null;

  useEffect(() => {
    latestCentsRef.current = principalCents;
  }, [principalCents]);

  // Debounce the RPC: typing a principal must not fire one quote per keystroke.
  useEffect(() => {
    if (!hasAmount || validationError) return;
    const timer = setTimeout(() => setDebouncedCents(principalCents), QUOTE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [hasAmount, principalCents, validationError]);

  const loadQuotes = useCallback(async (cents: number) => {
    const seq = ++requestSeqRef.current;
    // Keep the last quotes on screen while a new quote is in flight.
    if (mountedRef.current && !hasQuotesRef.current) {
      setLoading(true);
      setQuoteError(null);
    }

    try {
      const { data, error } = await quoteTimeDeposit(supabase, cents, null);
      reportNetworkResult(error);
      if (
        !mountedRef.current ||
        seq !== requestSeqRef.current ||
        cents !== latestCentsRef.current
      ) {
        return;
      }

      if (error || !data) {
        setQuoteError(toSavingsGoalErrorMessage(error, 'load'));
        setQuotes([]);
        hasQuotesRef.current = false;
      } else {
        setQuotes(data);
        setQuoteError(null);
        hasQuotesRef.current = true;
      }
    } catch (err: unknown) {
      reportNetworkResult(err);
      if (
        mountedRef.current &&
        seq === requestSeqRef.current &&
        cents === latestCentsRef.current
      ) {
        setQuoteError(toSavingsGoalErrorMessage(err, 'load'));
        setQuotes([]);
        hasQuotesRef.current = false;
      }
    } finally {
      if (
        mountedRef.current &&
        seq === requestSeqRef.current &&
        cents === latestCentsRef.current
      ) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!hasAmount || validationError) {
      setQuotes([]);
      setQuoteError(null);
      setLoading(false);
      hasQuotesRef.current = false;
      return;
    }
    void loadQuotes(debouncedCents);
  }, [debouncedCents, hasAmount, validationError, loadQuotes]);

  const selectedQuote =
    quotes.find((q) => q.term_days === selectedTerm) ?? quotes[0] ?? null;

  return (
    <View style={styles.container}>
      <Text variant="caption" color={colors.textSecondary} maxFontSizeMultiplier={1.4}>
        Compare indicative rates and maturity values across terms. No time deposit is
        opened and funds do not move.
      </Text>

      <Card style={styles.inputCard}>
        <TextField
          label="Principal amount"
          value={amountText}
          onChangeText={(text) => setAmountText(formatPrincipalInput(text))}
          keyboardType="decimal-pad"
          placeholder="50,000"
          error={validationError}
          helperText="₱1,000 to ₱100,000,000"
          maxFontSizeMultiplier={1.4}
          leftElement={
            <Text variant="amount" color={colors.ink} maxFontSizeMultiplier={1.4}>
              ₱
            </Text>
          }
          style={styles.amountInput}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {PRESET_PRINCIPALS.map((preset) => (
            <Chip
              key={preset.text}
              label={preset.label}
              selected={amountText === preset.text}
              onPress={() => setAmountText(preset.text)}
            />
          ))}
        </ScrollView>

        <Text
          variant="label"
          color={colors.ink}
          style={styles.termHeading}
          maxFontSizeMultiplier={1.4}
        >
          Term
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {TIME_DEPOSIT_TERMS.map((term) => (
            <Chip
              key={term}
              label={`${term} days`}
              selected={selectedTerm === term}
              onPress={() => setSelectedTerm(term)}
            />
          ))}
        </ScrollView>
      </Card>

      {!hasAmount ? (
        <EmptyState
          title="Enter a principal amount"
          description="Enter from ₱1,000 to ₱100,000,000 to compare term rates and maturity values."
          illustration={MASCOT_EMPTY}
          scrollable={false}
        />
      ) : validationError ? null : loading ? (
        <View
          style={styles.skeletonBox}
          testID="td-planner-skeleton"
          accessibilityLabel="Loading time deposit quotes"
        >
          <Skeleton width="100%" height={156} borderRadius={radius.md} />
          <Skeleton width="45%" height={22} borderRadius={radius.sm} />
          <Skeleton width="100%" height={240} borderRadius={radius.md} />
        </View>
      ) : quoteError ? (
        <EmptyState
          title="Rates unavailable"
          description={quoteError}
          descriptionAccessibilityRole="alert"
          illustration={MASCOT_ERROR}
          actionTitle="Try again"
          onAction={() => void loadQuotes(principalCents)}
          scrollable={false}
        />
      ) : selectedQuote ? (
        <>
          <Card style={styles.summaryCard}>
            <Text
              variant="label"
              color={colors.textSecondary}
              maxFontSizeMultiplier={1.4}
            >
              Projected maturity value
            </Text>
            <AmountText
              amountCentavos={selectedQuote.maturity_amount_cents}
              variant="amount"
              color={colors.ink}
              showSign={false}
              hidden={hideBalance}
            />

            <View style={styles.divider} />

            <View style={styles.metricRow}>
              <Text variant="body" color={colors.textSecondary}>
                Principal
              </Text>
              <AmountText
                amountCentavos={selectedQuote.principal_cents}
                variant="bodyStrong"
                hidden={hideBalance}
              />
            </View>

            <View style={styles.metricRow}>
              <Text variant="body" color={colors.textSecondary}>
                Term & rate
              </Text>
              <Text
                variant="bodyStrong"
                color={colors.ink}
                tabularNums
                maxFontSizeMultiplier={1.4}
              >
                {selectedQuote.term_days} days ·{' '}
                {selectedQuote.annual_rate_percent.toFixed(2)}% p.a.
              </Text>
            </View>

            <View style={styles.metricRow}>
              <Text variant="body" color={colors.textSecondary}>
                Projected interest
              </Text>
              <AmountText
                amountCentavos={selectedQuote.projected_interest_cents}
                direction="incoming"
                color={colors.primary}
                variant="bodyStrong"
                hidden={hideBalance}
              />
            </View>

            <View style={styles.metricRow}>
              <Text variant="body" color={colors.textSecondary}>
                Maturity date
              </Text>
              <Text variant="bodyStrong" color={colors.ink} maxFontSizeMultiplier={1.4}>
                {formatPlainDate(selectedQuote.maturity_date)}
              </Text>
            </View>

            <Text variant="caption" color={colors.textMuted} maxFontSizeMultiplier={1.4}>
              Simple interest on a {selectedQuote.day_count_basis}-day basis as of{' '}
              {formatPlainDate(selectedQuote.as_of_date)}.
            </Text>
          </Card>

          <View style={styles.comparisonSection}>
            <Text
              variant="title"
              color={colors.ink}
              accessibilityRole="header"
              maxFontSizeMultiplier={1.4}
            >
              Compare all terms
            </Text>
            <GroupedList testID="td-term-comparison-list">
              {quotes.map((q, index) => {
                const isSelected = q.term_days === selectedTerm;
                return (
                  <React.Fragment key={q.term_days}>
                    {index > 0 ? <ListHairline /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        hideBalance
                          ? `${q.term_days} days at ${q.annual_rate_percent.toFixed(2)}% per year, maturity hidden`
                          : `${q.term_days} days at ${q.annual_rate_percent.toFixed(2)}% per year, maturity ${formatPlainDate(q.maturity_date)}`
                      }
                      accessibilityState={{ selected: isSelected }}
                      feedbackType="highlight"
                      onPress={() => setSelectedTerm(q.term_days)}
                      style={groupedListStyles.row}
                    >
                      <View
                        style={[
                          groupedListStyles.disc,
                          styles.termDisc,
                          isSelected && styles.termDiscSelected,
                        ]}
                      >
                        <Landmark
                          size={LIST_ICON_SIZE}
                          color={isSelected ? colors.textInverse : colors.blueText}
                        />
                      </View>
                      <View style={styles.termTextCol}>
                        <Text
                          variant="bodyStrong"
                          color={colors.ink}
                          maxFontSizeMultiplier={1.4}
                        >
                          {q.term_days} days · {q.annual_rate_percent.toFixed(2)}% p.a.
                        </Text>
                        <View style={styles.interestRow}>
                          <Text
                            variant="caption"
                            color={colors.textSecondary}
                            maxFontSizeMultiplier={1.4}
                          >
                            {hideBalance ? 'Interest hidden' : 'Interest'}
                          </Text>
                          {!hideBalance ? (
                            <AmountText
                              amountCentavos={q.projected_interest_cents}
                              direction="incoming"
                              variant="caption"
                            />
                          ) : null}
                          <Text
                            variant="caption"
                            color={colors.textSecondary}
                            maxFontSizeMultiplier={1.4}
                          >
                            · Matures {formatPlainDate(q.maturity_date)}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.termRightCol}>
                        <AmountText
                          amountCentavos={q.maturity_amount_cents}
                          variant="bodyStrong"
                          hidden={hideBalance}
                        />
                        {isSelected ? <Check size={16} color={colors.primary} /> : null}
                      </View>
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </GroupedList>
          </View>
        </>
      ) : null}
    </View>
  );
}

export function TimeDepositPlannerScreen() {
  return (
    <FeatureScreen title="Time deposit planner">
      <TimeDepositPlannerContent />
    </FeatureScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  inputCard: {
    padding: spacing.base,
    gap: spacing.md,
  },
  amountInput: {
    fontFamily: typography.amount.fontFamily,
    fontSize: typography.amount.fontSize,
  },
  chipRow: {
    paddingVertical: spacing.xs,
  },
  termHeading: {
    marginTop: spacing.xs,
  },
  skeletonBox: {
    gap: spacing.md,
  },
  summaryCard: {
    padding: spacing.base,
    gap: spacing.md,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  comparisonSection: {
    gap: spacing.sm,
  },
  termDisc: {
    backgroundColor: colors.tintBlue,
  },
  termDiscSelected: {
    backgroundColor: colors.primary,
  },
  termTextCol: {
    flex: 1,
    gap: spacing.xs,
  },
  interestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  termRightCol: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
});
