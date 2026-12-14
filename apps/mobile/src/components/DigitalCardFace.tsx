import React from 'react';
import { BlurView } from 'expo-blur';
import { Nfc } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import {
  colors,
  radius,
  spacing,
  type CreditCardSummary,
  type DigitalDebitCard,
  type RevealedCardSecrets,
} from '@davao-bank/shared';
import { Logo } from './Logo';
import { Text } from './Text';

const TEXT_MAX_SCALE = 1.4;

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  savings: 'Savings',
  checking: 'Checking',
};

/** The server only supplies a last 4; the face always renders a grouped mask. */
export function groupedCardMask(last4: string): string {
  const digits = (last4 || '').replace(/\D/g, '').slice(-4);
  return `•••• •••• •••• ${digits || '••••'}`;
}

/** Grouped full PAN, only ever called with a transient revealed value. */
function groupPan(pan: string): string {
  return pan.replace(/(.{4})/g, '$1 ').trim();
}

function expiryLabel(month: number, year: number): string {
  return `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`;
}

/**
 * A token-based gradient built from the Kadayawan palette. Layered translucent
 * fills keep the face brand-accurate without adding a gradient dependency.
 */
function CardBackdrop() {
  return (
    <View style={styles.backdrop} pointerEvents="none" accessible={false}>
      <View style={styles.backdropPrimary} />
      <View style={styles.backdropBlue} />
      <View style={styles.backdropYellow} />
    </View>
  );
}

function ContactlessMark() {
  return (
    <View
      testID="card-contactless-mark"
      accessible={false}
      style={styles.contactlessMark}
    >
      <Nfc size={24} color={colors.textInverse} />
    </View>
  );
}

function Chip() {
  return (
    <View testID="card-chip" accessible={false} style={styles.chip}>
      <View style={styles.chipLine} />
      <View style={styles.chipLine} />
    </View>
  );
}

/** Only a frozen card carries a status pill; active cards stay uncluttered. */
function FrozenOverlay() {
  return (
    <View testID="card-frozen-overlay" accessible={false} style={styles.frozenOverlay}>
      <BlurView intensity={18} tint="light" style={StyleSheet.absoluteFill} />
      <View style={styles.frozenPill}>
        <Text
          variant="bodyStrong"
          color={colors.ink}
          maxFontSizeMultiplier={TEXT_MAX_SCALE}
        >
          Frozen
        </Text>
      </View>
    </View>
  );
}

function BrandRow({
  frozen,
  countdownSeconds,
}: {
  frozen: boolean;
  countdownSeconds?: number | null;
}) {
  return (
    <View style={styles.topRow}>
      <View style={styles.brand}>
        <Logo variant="mark" size={26} />
        <Text
          variant="bodyStrong"
          color={colors.textInverse}
          maxFontSizeMultiplier={TEXT_MAX_SCALE}
        >
          Davao Bank
        </Text>
      </View>
      {frozen ? <View style={styles.frozenSpacer} /> : null}
      {!frozen && countdownSeconds != null ? (
        <View
          testID="card-details-countdown"
          accessible
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          style={styles.countdownPill}
        >
          <Text
            variant="caption"
            color={colors.ink}
            tabularNums
            maxFontSizeMultiplier={TEXT_MAX_SCALE}
          >
            {`Hides in ${countdownSeconds}s`}
          </Text>
        </View>
      ) : null}
      {!frozen && countdownSeconds == null ? <ContactlessMark /> : null}
    </View>
  );
}

export interface DigitalCardFaceProps {
  card: DigitalDebitCard;
  cardholderName: string;
  testID?: string;
  /** Transient step-up result; rendered on the card face itself, never stored. */
  revealed?: RevealedCardSecrets | null;
  countdownSeconds?: number | null;
}

/** One realistic debit card face, tied to exactly one customer account. */
export function DigitalCardFace({
  card,
  cardholderName,
  testID,
  revealed,
  countdownSeconds,
}: DigitalCardFaceProps) {
  const typeLabel = card.linked_account_type
    ? (ACCOUNT_TYPE_LABELS[card.linked_account_type] ?? card.linked_account_type)
    : 'Savings';
  const accountLabel =
    card.linked_account_label || `${typeLabel} •• ${card.linked_account_last4 ?? '••••'}`;
  const holder = cardholderName.trim() || 'Davao Bank customer';
  const frozen = card.status === 'frozen';
  const secrets = revealed ?? null;
  const maskedExpiry = expiryLabel(card.expiry_month, card.expiry_year);
  const expiry = secrets?.expiry || maskedExpiry;

  return (
    <View
      testID={testID ?? `debit-card-face-${card.masked_last4}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        (secrets
          ? `Debit card number ${groupPan(secrets.pan)}, expires ${expiry}, CVV ${
              secrets.cvv
            }, cardholder ${holder}, ${accountLabel}${frozen ? ', frozen' : ''}`
          : `Debit card ending ${card.masked_last4}, expires ${maskedExpiry}, cardholder ${holder}, ${accountLabel}, ${
              frozen ? 'frozen' : 'active'
            }`) + (!frozen && countdownSeconds == null ? ', contactless payment' : '')
      }
      style={styles.face}
    >
      <CardBackdrop />
      <BrandRow frozen={frozen} countdownSeconds={secrets ? countdownSeconds : null} />
      <Chip />
      <Text
        testID={secrets ? 'revealed-card-number' : undefined}
        variant="amount"
        color={colors.textInverse}
        tabularNums
        adjustsFontSizeToFit
        numberOfLines={1}
        maxFontSizeMultiplier={TEXT_MAX_SCALE}
        style={styles.cardNumber}
      >
        {secrets ? groupPan(secrets.pan) : groupedCardMask(card.masked_last4)}
      </Text>
      <View style={styles.footer}>
        <View style={styles.footerColumn}>
          <Text
            variant="caption"
            color={colors.textInverse}
            numberOfLines={1}
            maxFontSizeMultiplier={TEXT_MAX_SCALE}
          >
            {holder}
          </Text>
          <Text
            variant="caption"
            color={colors.textInverse}
            numberOfLines={1}
            maxFontSizeMultiplier={TEXT_MAX_SCALE}
          >
            {accountLabel}
          </Text>
        </View>
        <View style={styles.footerRight}>
          <Text
            variant="caption"
            color={colors.textInverse}
            tabularNums
            maxFontSizeMultiplier={TEXT_MAX_SCALE}
            style={styles.validThru}
          >
            {`VALID THRU ${expiry}`}
          </Text>
          {secrets ? (
            <Text
              testID="revealed-card-cvv"
              variant="caption"
              color={colors.textInverse}
              tabularNums
              maxFontSizeMultiplier={TEXT_MAX_SCALE}
            >
              {`CVV ${secrets.cvv}`}
            </Text>
          ) : null}
        </View>
      </View>
      {frozen ? <FrozenOverlay /> : null}
    </View>
  );
}

export interface CreditCardFaceProps {
  card: CreditCardSummary;
  cardholderName: string;
  testID?: string;
}

/** The credit card gets the same brand treatment in the same carousel. */
export function CreditCardFace({ card, cardholderName, testID }: CreditCardFaceProps) {
  const holder = cardholderName.trim() || 'Davao Bank customer';
  const frozen = card.status === 'frozen';

  return (
    <View
      testID={testID ?? `credit-card-face-${card.masked_last4}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Credit card •• ${card.masked_last4}, cardholder ${holder}, ${
        frozen ? 'frozen' : 'active, contactless payment'
      }`}
      style={styles.face}
    >
      <CardBackdrop />
      <BrandRow frozen={frozen} />
      <Chip />
      <Text
        variant="amount"
        color={colors.textInverse}
        tabularNums
        adjustsFontSizeToFit
        numberOfLines={1}
        maxFontSizeMultiplier={TEXT_MAX_SCALE}
        style={styles.cardNumber}
      >
        {groupedCardMask(card.masked_last4)}
      </Text>
      <View style={styles.footer}>
        <View style={styles.footerColumn}>
          <Text
            variant="caption"
            color={colors.textInverse}
            numberOfLines={1}
            maxFontSizeMultiplier={TEXT_MAX_SCALE}
          >
            {holder}
          </Text>
          <Text
            variant="caption"
            color={colors.textInverse}
            numberOfLines={1}
            maxFontSizeMultiplier={TEXT_MAX_SCALE}
          >
            {`Credit card •• ${card.masked_last4}`}
          </Text>
        </View>
      </View>
      {frozen ? <FrozenOverlay /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  face: {
    minHeight: 192,
    overflow: 'hidden',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    padding: spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  backdropPrimary: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.primary,
  },
  backdropBlue: {
    position: 'absolute',
    top: -80,
    right: -60,
    width: 240,
    height: 240,
    borderRadius: radius.pill,
    backgroundColor: colors.blue,
    opacity: 0.4,
  },
  backdropYellow: {
    position: 'absolute',
    bottom: -120,
    left: -70,
    width: 260,
    height: 260,
    borderRadius: radius.pill,
    backgroundColor: colors.yellow,
    opacity: 0.14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    zIndex: 1,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  frozenSpacer: {
    width: 46,
    height: 28,
  },
  contactlessMark: {
    width: 46,
    height: 28,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  countdownPill: {
    minHeight: 28,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    width: 38,
    height: 26,
    justifyContent: 'space-around',
    borderRadius: radius.sm,
    backgroundColor: colors.textInverse,
    opacity: 0.75,
    paddingVertical: spacing.xs,
    zIndex: 1,
  },
  chipLine: {
    height: 1,
    backgroundColor: colors.primary,
    marginHorizontal: spacing.xs,
  },
  cardNumber: {
    marginVertical: spacing.sm,
    zIndex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.md,
    zIndex: 1,
  },
  footerColumn: {
    flex: 1,
    gap: spacing.xs,
  },
  footerRight: {
    gap: spacing.xs,
  },
  validThru: {
    textAlign: 'right',
  },
  frozenOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.42)',
    zIndex: 2,
  },
  frozenPill: {
    minHeight: 32,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
