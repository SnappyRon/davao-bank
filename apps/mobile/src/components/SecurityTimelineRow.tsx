import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Unlock,
} from 'lucide-react-native';
import { colors, spacing } from '@davao-bank/shared';
import type { SecurityEvent } from '../hooks/usePhase8Contracts';
import { formatEventTime, type SecurityTimelineGroup } from '../utils/securityTimeline';
import { Button } from './Button';
import { groupedListStyles, LIST_ICON_SIZE } from './GroupedList';
import { Pressable } from './Pressable';
import { Text } from './Text';

const MAX_TEXT_SCALE = 1.4;

/** One string for both the visible status pill and its VoiceOver label. */
export const ACTION_NEEDED_LABEL = 'Action needed';

function renderTimelineIcon(kind: string) {
  switch (kind) {
    case 'risky_payment_challenged':
    case 'risky_payment_warning':
      return <ShieldAlert size={LIST_ICON_SIZE} color={colors.orangeText} />;
    case 'risky_payment_confirmed':
      return <CheckCircle2 size={LIST_ICON_SIZE} color={colors.primary} />;
    case 'new_device':
      return <Smartphone size={LIST_ICON_SIZE} color={colors.blueText} />;
    case 'signin_failures':
    case 'code_failures':
    case 'account_locked':
      return <Lock size={LIST_ICON_SIZE} color={colors.redText} />;
    case 'password_changed':
    case 'mfa_changed':
      return <KeyRound size={LIST_ICON_SIZE} color={colors.blueText} />;
    case 'limit_changed':
      return <Sliders size={LIST_ICON_SIZE} color={colors.ink} />;
    case 'account_unlocked':
      return <Unlock size={LIST_ICON_SIZE} color={colors.primary} />;
    default:
      return <ShieldCheck size={LIST_ICON_SIZE} color={colors.primary} />;
  }
}

export interface SecurityTimelineRowProps {
  group: SecurityTimelineGroup;
  expanded: boolean;
  onToggle: () => void;
  onConfirm: (eventId: string) => void;
  onReport: (event: SecurityEvent) => void;
}

/** One compact, expandable timeline row. Only the open event in a group gets actions. */
export function SecurityTimelineRow({
  group,
  expanded,
  onToggle,
  onConfirm,
  onReport,
}: SecurityTimelineRowProps) {
  const time = formatEventTime(group.latest.created_at);
  const eventWord = group.count === 1 ? 'event' : 'events';
  const accessibilityLabel = [
    group.title,
    `${group.count} ${eventWord}`,
    group.needsAttention ? ACTION_NEEDED_LABEL : null,
    expanded ? 'Collapse' : 'Expand',
    time,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View testID="bantay-timeline-row">
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={accessibilityLabel}
        style={groupedListStyles.row}
      >
        <View
          style={[
            groupedListStyles.disc,
            group.latest.severity === 'high'
              ? styles.highSeverityDisc
              : styles.headerDisc,
          ]}
        >
          {renderTimelineIcon(group.kind)}
        </View>
        <View style={styles.text}>
          <Text
            variant="bodyStrong"
            color={colors.ink}
            numberOfLines={2}
            maxFontSizeMultiplier={MAX_TEXT_SCALE}
          >
            {group.title}
          </Text>
          {expanded ? null : (
            <Text
              variant="caption"
              color={colors.textSecondary}
              numberOfLines={1}
              maxFontSizeMultiplier={MAX_TEXT_SCALE}
            >
              {group.summary || 'Bantay is watching this event.'}
            </Text>
          )}
        </View>
        <View style={styles.meta}>
          {time ? (
            <Text
              variant="caption"
              color={colors.textMuted}
              maxFontSizeMultiplier={MAX_TEXT_SCALE}
            >
              {time}
            </Text>
          ) : null}
          {group.needsAttention ? (
            <View style={styles.status} testID="bantay-needs-action">
              <View style={styles.statusDot} />
              <Text
                variant="caption"
                color={colors.orangeText}
                maxFontSizeMultiplier={MAX_TEXT_SCALE}
              >
                {ACTION_NEEDED_LABEL}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>

      {expanded ? (
        <View style={styles.detail} testID="bantay-timeline-detail">
          {group.count > 1 ? (
            <Text variant="caption" color={colors.textMuted}>
              Latest of {group.count} events
            </Text>
          ) : null}
          <Text
            variant="caption"
            color={colors.ink}
            maxFontSizeMultiplier={MAX_TEXT_SCALE}
          >
            {group.explanation}
          </Text>
          <Text variant="caption" color={colors.textMuted}>
            {group.explanationSource === 'ai' ? 'Explained by Bantay AI' : 'Bantay'}
          </Text>
          {group.openEvent ? (
            <View style={styles.eventActions} testID="bantay-event-actions">
              <Button
                title="This was me"
                variant="secondary"
                onPress={() => onConfirm(group.openEvent!.id)}
                accessibilityLabel={`This was me, ${group.title}`}
                style={styles.eventBtn}
              />
              <Button
                title="Not me — lock account"
                variant="destructive"
                onPress={() => onReport(group.openEvent!)}
                accessibilityLabel={`Not me — lock account, ${group.title}`}
                style={styles.eventBtn}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerDisc: {
    backgroundColor: colors.tintBlue,
  },
  highSeverityDisc: {
    backgroundColor: colors.tintRed,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  meta: {
    alignItems: 'flex-end',
    gap: spacing.xs,
    maxWidth: 92,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.orangeText,
  },
  detail: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  // Stacked by default so both buttons fit at 1.4x text on a 360 pt screen.
  eventActions: {
    flexDirection: 'column',
    gap: spacing.md,
    paddingTop: spacing.xs,
  },
  eventBtn: {
    minHeight: 44,
  },
});
