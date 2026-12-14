import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { Info, AlertCircle } from 'lucide-react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import {
  colors,
  radius,
  size,
  spacing,
  toUserMessage,
  type FXRate,
  type FXPair,
  type FXPeriod,
  filterRatesByPeriod,
  calculateFXSummary,
  getVoiceOverSummary,
  isFxRateStale,
} from '@davao-bank/shared';
import type { RootStackParamList } from '../../App';
import { Text } from '../components/Text';
import { Card } from '../components/Card';
import { FeatureScreen } from '../components/FeatureScreen';
import { EmptyState } from '../components/EmptyState';
import { Pressable } from '../components/Pressable';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { supabase } from '../lib/supabase';
import { reportNetworkResult } from '../lib/networkStatus';
import { MASCOT_ERROR } from '../assets/illustrations';
import {
  FXRatesChart,
  CHART_WIDTH,
  CHART_HEIGHT,
  CHART_PADDING,
  type ChartData,
} from './fx/FXRatesChart';
import { FXRatesHistory } from './fx/FXRatesHistory';
import { FXRatesHero, PAIR_OPTIONS } from './fx/FXRatesHero';
import { FXConverter, type FXConverterRef } from './fx/FXConverter';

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

function formatFriendlyUpdatedDate(isoDate: string | null): string {
  if (!isoDate) return 'recently';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const [, , month, day] = match;
  return `${MONTHS_SHORT[Number(month) - 1]} ${Number(day)}`;
}

export function FXRatesScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'FXRates'>>();
  const [selectedPair, setSelectedPair] = useState<FXPair>('USD/PHP');
  const [selectedPeriod, setSelectedPeriod] = useState<FXPeriod>('1M');
  const [allRates, setAllRates] = useState<FXRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCachedData, setIsCachedData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);

  const converterRef = useRef<FXConverterRef>(null);
  const scrollViewRef = useRef<any>(null);

  useEffect(() => {
    if (route.params?.mode === 'convert') {
      setTimeout(() => {
        converterRef.current?.focus();
      }, 0);
    }
  }, [route.params?.mode]);

  const requestIdRef = useRef(0);

  const currentPairMeta = useMemo(() => {
    return PAIR_OPTIONS.find((p) => p.pair === selectedPair) || PAIR_OPTIONS[0];
  }, [selectedPair]);

  const loadFXRates = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;
    try {
      setLoading(true);
      setLoadError(null);
      const { data, error } = await supabase
        .from('fx_rates')
        .select('*')
        .eq('base', currentPairMeta.base)
        .eq('quote', 'PHP')
        .order('rate_date', { ascending: true });

      reportNetworkResult(error);
      if (requestIdRef.current !== currentRequestId) return;

      if (error) {
        console.warn('Failed to load fx rates from Supabase:', error.message);
        setAllRates([]);
        setIsCachedData(false);
        setLoadError(toUserMessage(error, 'load'));
      } else if (data && data.length > 0) {
        setAllRates(data as FXRate[]);
        setIsCachedData(false);
        setLoadError(null);
      } else {
        setAllRates([]);
        setIsCachedData(false);
        setLoadError(null);
      }
    } catch (err: unknown) {
      reportNetworkResult(err);
      if (requestIdRef.current !== currentRequestId) return;
      console.warn('Error fetching FX rates:', err);
      setAllRates([]);
      setIsCachedData(false);
      setLoadError(toUserMessage(err, 'load'));
    } finally {
      if (requestIdRef.current === currentRequestId) {
        setLoading(false);
      }
    }
  }, [currentPairMeta.base]);

  useEffect(() => {
    setScrubIndex(null);
    loadFXRates();
  }, [selectedPair, loadFXRates]);

  const periodRates = useMemo(() => {
    return filterRatesByPeriod(allRates, selectedPeriod);
  }, [allRates, selectedPeriod]);

  const summary = useMemo(() => {
    return calculateFXSummary(allRates);
  }, [allRates]);

  const voiceOverSummary = useMemo(() => {
    return getVoiceOverSummary(currentPairMeta.base, 'PHP', selectedPeriod, periodRates);
  }, [currentPairMeta.base, selectedPeriod, periodRates]);

  const chartData = useMemo<ChartData | null>(() => {
    if (!periodRates || periodRates.length === 0) return null;

    const values = periodRates.map((r) => Number(r.rate));
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const range = maxVal - minVal || 0.0001;

    const plotWidth = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
    const plotHeight = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom;

    const points = periodRates.map((r, i) => {
      const x = CHART_PADDING.left + (i / (periodRates.length - 1 || 1)) * plotWidth;
      const normalizedY = (Number(r.rate) - minVal) / range;
      const y = CHART_PADDING.top + (1 - normalizedY) * plotHeight;
      return { x, y, rate: Number(r.rate), date: r.rate_date };
    });

    let linePath = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      linePath += ` L ${points[i].x} ${points[i].y}`;
    }

    const areaBottom = CHART_HEIGHT - CHART_PADDING.bottom;
    const areaPath = `${linePath} L ${points[points.length - 1].x} ${areaBottom} L ${points[0].x} ${areaBottom} Z`;

    return {
      points,
      linePath,
      areaPath,
      minVal,
      maxVal,
      firstDate: periodRates[0].rate_date,
      lastDate: periodRates[periodRates.length - 1].rate_date,
    };
  }, [periodRates]);

  const activePoint =
    scrubIndex !== null && chartData && chartData.points[scrubIndex]
      ? chartData.points[scrubIndex]
      : chartData && chartData.points.length > 0
        ? chartData.points[chartData.points.length - 1]
        : null;

  const updatedLabel = formatFriendlyUpdatedDate(summary?.rateDate ?? null);

  return (
    <FeatureScreen
      title="FX reference rates"
      contentContainerStyle={styles.scrollContent}
      scrollViewRef={scrollViewRef}
    >
      <View style={styles.subtitleRow}>
        <Text variant="caption" color={colors.textMuted} style={styles.subtitleText}>
          ECB reference rate · updated {updatedLabel}
        </Text>
        <Pressable
          onPress={() => setDisclaimerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="About reference rates"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.infoButton}
        >
          <Info size={18} color={colors.textMuted} />
        </Pressable>
      </View>

      <FXConverter
        ref={converterRef}
        pair={selectedPair}
        rate={summary?.latestRate ?? null}
        rateDate={summary?.rateDate ?? null}
        stale={summary?.rateDate ? isFxRateStale(summary.rateDate) : false}
        loading={loading}
      />

      {isCachedData && allRates.length > 0 && (
        <View style={styles.cachedNotice}>
          <AlertCircle size={16} color={colors.orangeText} />
          <Text
            variant="caption"
            color={colors.orangeText}
            style={styles.cachedNoticeText}
            maxFontSizeMultiplier={1.4}
          >
            Live updates unavailable. Showing the latest saved rates.
          </Text>
        </View>
      )}

      {loadError && !loading && allRates.length === 0 ? (
        <EmptyState
          title="Reference rates unavailable"
          description={loadError}
          descriptionAccessibilityRole="alert"
          illustration={MASCOT_ERROR}
          illustrationTestID="fx-error-mascot"
          actionTitle="Try again"
          onAction={() => void loadFXRates()}
          scrollable={false}
        />
      ) : (
        <>
          {loadError ? (
            <View style={styles.errorContainer}>
              <View style={styles.errorRow}>
                <AlertCircle size={16} color={colors.redText} />
                <Text
                  variant="caption"
                  color={colors.redText}
                  accessibilityRole="alert"
                  style={styles.errorText}
                  maxFontSizeMultiplier={1.4}
                >
                  {loadError}
                </Text>
              </View>
              <Button
                title="Try again"
                variant="secondary"
                onPress={() => void loadFXRates()}
              />
            </View>
          ) : null}

          <FXRatesHero
            selectedPair={selectedPair}
            selectedPeriod={selectedPeriod}
            onSelectPair={(pair) => {
              setSelectedPair(pair);
              setScrubIndex(null);
            }}
            onSelectPeriod={(period) => {
              setSelectedPeriod(period);
              setScrubIndex(null);
            }}
            loading={loading}
            summary={summary}
            activePoint={activePoint}
            baseCurrency={currentPairMeta.base}
            pairLabel={currentPairMeta.label}
          />

          <FXRatesChart
            loading={loading}
            chartData={chartData}
            activePoint={activePoint}
            baseCurrency={currentPairMeta.base}
            voiceOverSummary={voiceOverSummary}
            onScrub={setScrubIndex}
          />

          <View style={styles.calendarNoticeRow}>
            <Info size={14} color={colors.textMuted} />
            <Text
              variant="caption"
              color={colors.textMuted}
              style={styles.calendarNoticeText}
            >
              Weekends and bank holidays are skipped by the ECB. Gaps between business
              days are normal.
            </Text>
          </View>

          <FXRatesHistory rates={periodRates} baseCurrency={currentPairMeta.base} />
        </>
      )}

      <Sheet
        visible={disclaimerOpen}
        onClose={() => setDisclaimerOpen(false)}
        title="About reference rates"
      >
        <Text variant="body" color={colors.textSecondary}>
          These are indicative reference rates from the European Central Bank, shown for
          planning only. They are not a Davao Bank rate.
        </Text>
        <Text variant="body" color={colors.textSecondary} style={styles.sheetParagraph}>
          Davao Bank does not offer foreign exchange trading or currency conversion. The
          amounts you see here are estimates based on published reference rates.
        </Text>
        <Text variant="caption" color={colors.textMuted} style={styles.sheetParagraph}>
          Source: ECB reference rates via Frankfurter, updated daily on business days.
        </Text>
      </Sheet>
    </FeatureScreen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: spacing['4xl'],
    paddingTop: spacing.sm,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  subtitleText: {
    flexShrink: 1,
  },
  infoButton: {
    marginLeft: spacing.xs,
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cachedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.tintOrange,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  cachedNoticeText: {
    marginLeft: spacing.xs,
    flex: 1,
  },
  errorContainer: {
    gap: spacing.sm,
    backgroundColor: colors.tintRed,
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginBottom: spacing.md,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorText: {
    flex: 1,
  },
  calendarNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  calendarNoticeText: {
    marginLeft: spacing.xs,
    flex: 1,
  },
  sheetParagraph: {
    marginTop: spacing.sm,
  },
});
