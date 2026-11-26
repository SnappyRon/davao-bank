import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '@davao-bank/shared';
import { FeatureScreen, Text } from '../components';
import {
  BANTAY_PROTECT_FOOTER,
  BANTAY_PROTECT_INTRO,
  BANTAY_PROTECT_SECTIONS,
} from '../utils/incidentCopy';

const TEXT_SCALE = 1.4;

/** Six short, fixed sections. No model text, no detection detail, no guarantees. */
export function BantayProtectScreen() {
  return (
    <FeatureScreen
      title="How Bantay protects you"
      scrollViewTestID="bantay-protect-screen"
      footer={
        <View style={styles.footer} testID="bantay-protect-footer">
          <Text
            variant="caption"
            color={colors.textMuted}
            maxFontSizeMultiplier={TEXT_SCALE}
          >
            {BANTAY_PROTECT_FOOTER}
          </Text>
        </View>
      }
    >
      <View style={styles.content}>
        <Text
          variant="body"
          color={colors.textSecondary}
          maxFontSizeMultiplier={TEXT_SCALE}
        >
          {BANTAY_PROTECT_INTRO.en}
        </Text>

        {BANTAY_PROTECT_SECTIONS.map((section, index) => (
          <View
            key={section.id}
            style={styles.section}
            testID={`bantay-protect-${section.id}`}
          >
            <Text
              variant="bodyStrong"
              color={colors.ink}
              accessibilityRole="header"
              maxFontSizeMultiplier={TEXT_SCALE}
            >
              {section.heading}
            </Text>
            <Text variant="body" color={colors.ink} maxFontSizeMultiplier={TEXT_SCALE}>
              {section.body}
            </Text>
            {index < BANTAY_PROTECT_SECTIONS.length - 1 ? (
              <View style={styles.hairline} />
            ) : null}
          </View>
        ))}
      </View>
    </FeatureScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.base,
  },
  section: {
    gap: spacing.xs,
  },
  hairline: {
    height: 1,
    backgroundColor: colors.border,
    marginTop: spacing.sm,
  },
  footer: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
