import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import {
  addMonthsIso,
  colors,
  getManilaTodayIso,
  isValidCalendarIsoDate,
  radius,
  size,
  spacing,
} from '@davao-bank/shared';
import { Pressable } from './Pressable';
import { Sheet } from './Sheet';
import { Text } from './Text';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

type MonthCursor = { year: number; month: number };

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function monthKey(year: number, month: number): string {
  return `${year}-${pad(month + 1)}`;
}

function cursorFromIso(iso: string): MonthCursor {
  if (!isValidCalendarIsoDate(iso)) return { year: 1970, month: 0 };
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) - 1 };
}

function monthTitle(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function dayTitle(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export interface DatePickerSheetProps {
  visible: boolean;
  /** Selected ISO calendar date, or an empty string when nothing is chosen. */
  value: string;
  onSelect: (iso: string) => void;
  onClose: () => void;
  minDateIso?: string;
  maxDateIso?: string;
  title?: string;
  /** Overrides the Manila date for deterministic tests. */
  todayIso?: string;
}

/**
 * A calendar date picker in a bottom sheet. Uses no extra dependency: the
 * month grid is built from plain calendar dates and every day is a labelled
 * button, so it works with VoiceOver, TalkBack and role-based tests.
 */
export function DatePickerSheet({
  visible,
  value,
  onSelect,
  onClose,
  minDateIso,
  maxDateIso,
  title = 'Choose target date',
  todayIso,
}: DatePickerSheetProps) {
  const today = todayIso ?? getManilaTodayIso();
  const min = minDateIso ?? today;
  const max = maxDateIso ?? addMonthsIso(today, 360);
  const [cursor, setCursor] = useState<MonthCursor>(() =>
    cursorFromIso(isValidCalendarIsoDate(value) ? value : min)
  );

  useEffect(() => {
    if (!visible || !isValidCalendarIsoDate(value)) return;
    setCursor(cursorFromIso(value));
  }, [visible, value]);

  const cells = useMemo(() => {
    const firstWeekday = new Date(cursor.year, cursor.month, 1).getDay();
    const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
    const result: Array<string | null> = Array(firstWeekday).fill(null);
    for (let day = 1; day <= daysInMonth; day++) {
      result.push(toIso(cursor.year, cursor.month, day));
    }
    return result;
  }, [cursor]);

  const canGoBack = monthKey(cursor.year, cursor.month - 1) >= min.slice(0, 7);
  const canGoForward = monthKey(cursor.year, cursor.month + 1) <= max.slice(0, 7);

  const shiftMonth = (delta: number) => {
    const shifted = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: shifted.getFullYear(), month: shifted.getMonth() });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.container}>
        <View style={styles.monthRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            disabled={!canGoBack}
            onPress={() => shiftMonth(-1)}
            style={styles.navButton}
          >
            <ChevronLeft size={size.touch / 2} color={colors.ink} />
          </Pressable>
          <Text
            variant="bodyStrong"
            color={colors.ink}
            accessibilityRole="header"
            maxFontSizeMultiplier={1.4}
          >
            {monthTitle(cursor.year, cursor.month)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next month"
            disabled={!canGoForward}
            onPress={() => shiftMonth(1)}
            style={styles.navButton}
          >
            <ChevronRight size={size.touch / 2} color={colors.ink} />
          </Pressable>
        </View>

        <View style={styles.weekRow}>
          {WEEKDAYS.map((weekday) => (
            <Text
              key={weekday}
              variant="caption"
              color={colors.textSecondary}
              align="center"
              style={styles.weekCell}
            >
              {weekday}
            </Text>
          ))}
        </View>

        <View style={styles.dayGrid}>
          {cells.map((iso, index) =>
            iso === null ? (
              <View key={`blank-${index}`} style={styles.dayCell} />
            ) : (
              <Pressable
                key={iso}
                accessibilityRole="button"
                accessibilityLabel={dayTitle(iso)}
                accessibilityState={{
                  selected: iso === value,
                  disabled: iso < min || iso > max,
                }}
                disabled={iso < min || iso > max}
                feedbackType="highlight"
                onPress={() => {
                  onSelect(iso);
                  onClose();
                }}
                style={[styles.dayCell, iso === value && styles.dayCellSelected]}
              >
                <Text
                  variant="body"
                  color={iso === value ? colors.textInverse : colors.ink}
                  align="center"
                  maxFontSizeMultiplier={1.4}
                >
                  {Number(iso.slice(8, 10))}
                </Text>
              </Pressable>
            )
          )}
        </View>

        <Text variant="caption" color={colors.textMuted} maxFontSizeMultiplier={1.4}>
          Dates are shown in Philippine time.
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  navButton: {
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  weekRow: { flexDirection: 'row' },
  weekCell: { flex: 1 },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    flex: 1,
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  dayCellSelected: { backgroundColor: colors.primary },
});
