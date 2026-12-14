import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import {
  AccessibilityInfo,
  AppState,
  ScrollView,
  StyleSheet,
  Switch,
  View,
  findNodeHandle,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AlertCircle,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
  Snowflake,
} from 'lucide-react-native';
import {
  colors,
  fetchMyCards,
  fetchUserProfile,
  formatCentavosToPHP,
  phpToCentavos,
  radius,
  replaceCard,
  revealCardSecrets,
  setCardDailyLimit,
  setCardFrozen,
  setCardOnlinePurchases,
  size,
  spacing,
  toUserMessage,
  type DigitalDebitCard,
  type RevealedCardSecrets,
} from '@davao-bank/shared';
import type { RootStackParamList } from '../../App';
import { useSettings } from '../context/SettingsContext';
import { useTotpPrompt } from '../context/PasswordPromptContext';
import { supabase } from '../lib/supabase';
import { retryStepUp } from '../utils/stepUpRetry';
import { useConfirmSheet } from '../hooks/useConfirmSheet';
import {
  AmountText,
  Button,
  Card,
  DigitalCardFace,
  FeatureScreen,
  ListHairline,
  Pressable,
  StepUpSetupLink,
  Text,
  TextField,
  useToast,
} from '../components';
import { APPLE_WALLET_BUTTON_LABEL, AppleWalletInfoSheet } from './CardsScreen';

const TEXT_MAX_SCALE = 1.4;
const SECRET_DISPLAY_MS = 30_000;
const MAX_DAILY_LIMIT_CENTS = 500_000_000;

type AuthResult = { success: boolean; cancelled?: boolean; error?: string };

/** Compact copy control that sits directly under the revealed card face. */
function CopyChip({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      feedbackType="highlight"
      onPress={onPress}
      style={styles.copyChip}
    >
      {icon}
      <Text
        variant="caption"
        color={colors.primary}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={TEXT_MAX_SCALE}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CardDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'CardDetail'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const focus = route.params.focus;
  const limitsFirst = focus === 'limits';
  const { hideBalance, confirmMoneyAction } = useSettings();
  const promptTotp = useTotpPrompt();
  const { showConfirmation, confirmSheet } = useConfirmSheet();
  const toast = useToast();

  const [card, setCard] = useState<DigitalDebitCard>(route.params.card);
  const [cardholderName, setCardholderName] = useState('Davao Bank customer');
  const [revealed, setRevealed] = useState<RevealedCardSecrets | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(SECRET_DISPLAY_MS / 1000);
  const [walletVisible, setWalletVisible] = useState(false);
  const [limitInput, setLimitInput] = useState(
    (route.params.card.daily_limit_cents / 100).toFixed(2)
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const errorRef = useRef<React.ComponentRef<typeof View>>(null);

  const hideSecrets = useCallback(() => {
    setRevealed((current) => {
      if (current && typeof AccessibilityInfo.announceForAccessibility === 'function') {
        AccessibilityInfo.announceForAccessibility('Card details hidden');
      }
      return null;
    });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let current = true;
    void (async () => {
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (!authData?.user) return;
        const result = await fetchUserProfile(supabase, authData.user.id);
        if (!current || result.error) return;
        setCardholderName(result.data?.full_name?.trim() || 'Davao Bank customer');
      } catch {
        // Keep the generic holder when auth or profile lookup is unavailable.
      }
    })();
    return () => {
      current = false;
      mountedRef.current = false;
      setRevealed(null);
    };
  }, []);

  // A-06: errors must be an announced, focused stop, not just a visual box.
  useEffect(() => {
    const node = errorRef.current ? findNodeHandle(errorRef.current) : null;
    if (
      error &&
      node != null &&
      typeof AccessibilityInfo.setAccessibilityFocus === 'function'
    ) {
      AccessibilityInfo.setAccessibilityFocus(node);
    }
  }, [error]);

  useEffect(() => {
    if (!revealed) {
      setSecondsRemaining(SECRET_DISPLAY_MS / 1000);
      return;
    }
    setSecondsRemaining(SECRET_DISPLAY_MS / 1000);
    const timer = setTimeout(hideSecrets, SECRET_DISPLAY_MS);
    const interval = setInterval(
      () => setSecondsRemaining((value) => Math.max(0, value - 1)),
      1000
    );
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') hideSecrets();
    });
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      subscription?.remove();
    };
  }, [revealed, hideSecrets]);

  // Losing focus is as sensitive as backgrounding: no transient digits survive.
  useFocusEffect(
    useCallback(() => {
      return () => hideSecrets();
    }, [hideSecrets])
  );

  const copyValue = useCallback(
    async (value: string, message: string) => {
      try {
        await Clipboard.setStringAsync(value);
        toast.show(message);
      } catch {
        toast.show('Could not copy');
      }
    },
    [toast]
  );

  const authorize = useCallback(
    async (title: string, message: string): Promise<AuthResult> => {
      return confirmMoneyAction({ title, message });
    },
    [confirmMoneyAction]
  );

  const handleReveal = useCallback(async () => {
    setError(null);
    const auth = await authorize(
      'Reveal card details',
      'Confirm your identity to show the card number and CVV.'
    );
    if (!auth.success) {
      setError(
        auth.cancelled
          ? 'Authorization cancelled. No card details were shown.'
          : auth.error || 'Authorization failed.'
      );
      return;
    }

    setBusy(true);
    try {
      const result = await retryStepUp(
        () => revealCardSecrets(supabase, card.id),
        promptTotp
      );
      if (result.error) throw result.error;
      if (!result.data) throw new Error('Card details unavailable');
      if (mountedRef.current) setRevealed(result.data);
    } catch (err) {
      if (mountedRef.current) setError(toUserMessage(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [authorize, card.id, promptTotp]);

  const handleFreeze = useCallback(async () => {
    setError(null);
    const freezing = card.status !== 'frozen';
    if (card.status === 'replaced' || card.status === 'closed') return;
    const auth = await authorize(
      freezing ? 'Freeze card' : 'Unfreeze card',
      freezing
        ? 'Confirm that you want to freeze this card.'
        : 'Confirm that you want to unfreeze this card.'
    );
    if (!auth.success) {
      setError(
        auth.cancelled
          ? 'Authorization cancelled. The card was not changed.'
          : auth.error || 'Authorization failed.'
      );
      return;
    }

    setBusy(true);
    try {
      const result = await retryStepUp(
        () => setCardFrozen(supabase, card.id, freezing, card),
        promptTotp
      );
      if (result.error) throw result.error;
      if (mountedRef.current) {
        setCard((current) => ({
          ...current,
          status: result.data?.status ?? (freezing ? 'frozen' : 'active'),
        }));
        toast.show(freezing ? 'Card frozen' : 'Card unfrozen');
      }
    } catch (err) {
      if (mountedRef.current) setError(toUserMessage(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [authorize, card, promptTotp, toast]);

  const handleOnlinePurchases = useCallback(async () => {
    setError(null);
    const enabling = !card.online_purchases_enabled;
    const auth = await authorize(
      enabling ? 'Allow online purchases' : 'Block online purchases',
      enabling
        ? 'Confirm that online purchases should be allowed for this card.'
        : 'Confirm that online purchases should be blocked for this card.'
    );
    if (!auth.success) {
      setError(
        auth.cancelled
          ? 'Authorization cancelled. The card was not changed.'
          : auth.error || 'Authorization failed.'
      );
      return;
    }

    setBusy(true);
    try {
      const result = await retryStepUp(
        () => setCardOnlinePurchases(supabase, card.id, enabling, card),
        promptTotp
      );
      if (result.error) throw result.error;
      if (mountedRef.current) {
        setCard((current) => ({
          ...current,
          online_purchases_enabled: result.data?.online_purchases_enabled ?? enabling,
        }));
        toast.show(enabling ? 'Online purchases allowed' : 'Online purchases blocked');
      }
    } catch (err) {
      if (mountedRef.current) setError(toUserMessage(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [authorize, card, promptTotp, toast]);

  const handleDailyLimit = useCallback(async () => {
    setError(null);
    const limitCents = phpToCentavos(limitInput);
    if (
      !Number.isInteger(limitCents) ||
      limitCents <= 0 ||
      limitCents > MAX_DAILY_LIMIT_CENTS
    ) {
      setError('Daily limit must be greater than zero and within the bank maximum.');
      return;
    }
    const auth = await authorize(
      'Change daily limit',
      'Confirm the new daily card limit.'
    );
    if (!auth.success) {
      setError(
        auth.cancelled
          ? 'Authorization cancelled. The limit was not changed.'
          : auth.error || 'Authorization failed.'
      );
      return;
    }

    setBusy(true);
    try {
      const result = await retryStepUp(
        () => setCardDailyLimit(supabase, card.id, limitCents, card),
        promptTotp
      );
      if (result.error) throw result.error;
      const savedCents = result.data?.daily_limit_cents ?? limitCents;
      if (mountedRef.current) {
        setCard((current) => ({
          ...current,
          daily_limit_cents: savedCents,
        }));
        setLimitInput((savedCents / 100).toFixed(2));
      }

      // The control RPC returns the saved cap, but only get_my_cards carries
      // the server's refreshed remaining-today value. Read both so the screen
      // never keeps showing the previous limit after a successful save.
      try {
        const refreshed = await fetchMyCards(supabase);
        if (!refreshed.error && refreshed.data && mountedRef.current) {
          const fresh = refreshed.data.debit_cards.find((item) => item.id === card.id);
          if (fresh) {
            setCard((current) => ({ ...current, ...fresh }));
            setLimitInput((fresh.daily_limit_cents / 100).toFixed(2));
          }
        }
      } catch {
        // The saved value from the control RPC is still authoritative here.
      }
      if (mountedRef.current) {
        toast.show(`Daily limit updated to ${formatCentavosToPHP(savedCents)}`);
      }
    } catch (err) {
      if (mountedRef.current) setError(toUserMessage(err));
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }, [authorize, card, limitInput, promptTotp, toast]);

  const handleReplace = useCallback(() => {
    showConfirmation({
      title: 'Replace this card?',
      message: 'Your current card will stop working. A new card is issued by the server.',
      confirmLabel: 'Replace card',
      cancelLabel: 'Keep card',
      destructive: true,
      onConfirm: async () => {
        setError(null);
        const auth = await authorize(
          'Replace card',
          'Confirm that you want to replace this card.'
        );
        if (!auth.success) {
          setError(
            auth.cancelled
              ? 'Authorization cancelled. The card was not replaced.'
              : auth.error || 'Authorization failed.'
          );
          return;
        }
        setBusy(true);
        try {
          const result = await retryStepUp(() => replaceCard(supabase), promptTotp);
          if (result.error) throw result.error;
          if (mountedRef.current) {
            setRevealed(null);
            setCard((current) => ({ ...current, status: 'replaced' }));
            toast.show('Card replaced');
            // Staying here would leave the user on the now-disabled old card.
            navigation.goBack();
          }
        } catch (err) {
          if (mountedRef.current) setError(toUserMessage(err));
        } finally {
          if (mountedRef.current) setBusy(false);
        }
      },
    });
  }, [authorize, navigation, promptTotp, showConfirmation, toast]);

  const revealSection = (
    <View testID="card-reveal-section" style={styles.revealSection}>
      {revealed ? (
        <View testID="revealed-card-secrets" style={styles.copyRow}>
          <CopyChip
            label="Copy card number"
            icon={<Copy size={16} color={colors.primary} />}
            onPress={() => void copyValue(revealed.pan, 'Card number copied')}
          />
          <CopyChip
            label="Copy expiry"
            icon={<Copy size={16} color={colors.primary} />}
            onPress={() => void copyValue(revealed.expiry, 'Expiry copied')}
          />
          <CopyChip
            label="Copy CVV"
            icon={<Copy size={16} color={colors.primary} />}
            onPress={() => void copyValue(revealed.cvv, 'CVV copied')}
          />
          <CopyChip
            label="Hide card details"
            icon={<EyeOff size={16} color={colors.primary} />}
            onPress={hideSecrets}
          />
        </View>
      ) : (
        <Button
          title="Show card details"
          variant="secondary"
          loading={busy}
          disabled={card.status === 'replaced' || card.status === 'closed'}
          onPress={() => void handleReveal()}
          icon={<Eye size={18} color={colors.primary} />}
        />
      )}
    </View>
  );

  const controlsSection = (
    <Card style={styles.sectionCard}>
      <Text variant="h2">Controls</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={APPLE_WALLET_BUTTON_LABEL}
        onPress={() => setWalletVisible(true)}
        style={styles.controlRow}
      >
        <Text variant="bodyStrong">{APPLE_WALLET_BUTTON_LABEL}</Text>
      </Pressable>
      <ListHairline />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={card.status === 'frozen' ? 'Unfreeze card' : 'Freeze card'}
        onPress={() => void handleFreeze()}
        disabled={busy || card.status === 'replaced' || card.status === 'closed'}
        style={styles.controlRow}
      >
        <Snowflake size={18} color={colors.primary} />
        <Text variant="bodyStrong">
          {card.status === 'frozen' ? 'Unfreeze card' : 'Freeze card'}
        </Text>
      </Pressable>
      <ListHairline />
      <View style={styles.switchRow}>
        <Text variant="bodyStrong">Online purchases</Text>
        <Switch
          accessibilityLabel="Online purchases"
          value={card.online_purchases_enabled}
          onValueChange={() => void handleOnlinePurchases()}
          disabled={busy}
        />
      </View>
    </Card>
  );

  const dailyLimitSection = (
    <View testID="daily-limit-section">
      <Card style={styles.sectionCard}>
        <Text variant="h2">Daily limit</Text>
        <Text
          variant="caption"
          color={colors.textSecondary}
          maxFontSizeMultiplier={TEXT_MAX_SCALE}
        >
          Remaining today{' '}
        </Text>
        <AmountText
          amountCentavos={card.remaining_card_day_spend_cents ?? 0}
          hidden={hideBalance}
          variant="caption"
        />
        <TextField
          label="Daily card limit"
          value={limitInput}
          onChangeText={setLimitInput}
          keyboardType="numeric"
          maxFontSizeMultiplier={TEXT_MAX_SCALE}
          helperText="The card limit cannot exceed the bank's maximum."
        />
        <Button
          title="Save daily limit"
          variant="secondary"
          loading={busy}
          onPress={() => void handleDailyLimit()}
        />
      </Card>
    </View>
  );

  return (
    <FeatureScreen
      title={limitsFirst ? 'Card limits' : 'Card details'}
      isProcessing={busy}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <DigitalCardFace
          card={card}
          cardholderName={cardholderName}
          revealed={revealed}
          countdownSeconds={revealed ? secondsRemaining : null}
        />

        {error ? (
          <View
            ref={errorRef}
            testID="card-detail-error"
            style={styles.errorBox}
            accessible
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            accessibilityLabel={`Error: ${error}`}
          >
            <AlertCircle size={18} color={colors.redText} />
            <Text
              variant="body"
              color={colors.redText}
              maxFontSizeMultiplier={TEXT_MAX_SCALE}
            >
              {error}
            </Text>
            <StepUpSetupLink error={error} onClose={() => setError(null)} />
          </View>
        ) : null}

        {limitsFirst ? (
          <>
            {dailyLimitSection}
            {revealSection}
            {controlsSection}
          </>
        ) : (
          <>
            {revealSection}
            {controlsSection}
            {dailyLimitSection}
          </>
        )}

        <Button
          title="Replace card"
          variant="destructive"
          loading={busy}
          disabled={card.status === 'replaced' || card.status === 'closed'}
          onPress={handleReplace}
          icon={<RefreshCw size={18} color={colors.redText} />}
        />
      </ScrollView>
      <AppleWalletInfoSheet
        visible={walletVisible}
        onClose={() => setWalletVisible(false)}
      />
      {confirmSheet}
    </FeatureScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  revealSection: {
    gap: spacing.sm,
  },
  copyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  copyChip: {
    flexGrow: 1,
    flexBasis: '40%',
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sectionCard: {
    gap: spacing.md,
  },
  errorBox: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.tintRed,
  },
  controlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.touch,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: size.touch,
  },
});
