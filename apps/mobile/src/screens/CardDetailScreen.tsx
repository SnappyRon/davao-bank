import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { AppState, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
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
  fetchUserProfile,
  phpToCentavos,
  radius,
  replaceCard,
  revealCardSecrets,
  setCardDailyLimit,
  setCardFrozen,
  setCardOnlinePurchases,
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

function groupPan(pan: string): string {
  return pan.replace(/(.{4})/g, '$1 ').trim();
}

export function CardDetailScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'CardDetail'>>();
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

  const hideSecrets = useCallback(() => setRevealed(null), []);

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
      if (mountedRef.current) {
        setCard((current) => ({
          ...current,
          daily_limit_cents: result.data?.daily_limit_cents ?? limitCents,
        }));
        toast.show('Daily limit updated');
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
            toast.show('Card replaced. Return to Cards to see your new card.');
          }
        } catch (err) {
          if (mountedRef.current) setError(toUserMessage(err));
        } finally {
          if (mountedRef.current) setBusy(false);
        }
      },
    });
  }, [authorize, promptTotp, showConfirmation, toast]);

  return (
    <FeatureScreen title="Card details" isProcessing={busy}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <DigitalCardFace card={card} cardholderName={cardholderName} />

        {error ? (
          <View
            testID="card-detail-error"
            style={styles.errorBox}
            accessibilityRole="alert"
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

        <Card style={styles.sectionCard}>
          <Text variant="h2">Card number</Text>
          {revealed ? (
            <View testID="revealed-card-secrets" style={styles.revealedSecrets}>
              <Text variant="title" tabularNums maxFontSizeMultiplier={TEXT_MAX_SCALE}>
                {groupPan(revealed.pan)}
              </Text>
              <Text variant="body" tabularNums maxFontSizeMultiplier={TEXT_MAX_SCALE}>
                CVV {revealed.cvv} · Expires {revealed.expiry}
              </Text>
              <Text
                testID="card-details-countdown"
                variant="caption"
                color={colors.textMuted}
                maxFontSizeMultiplier={TEXT_MAX_SCALE}
              >
                {`Hides in ${secondsRemaining}s`}
              </Text>
              <Button
                title="Copy card number"
                variant="secondary"
                onPress={() => void copyValue(revealed.pan, 'Card number copied')}
                icon={<Copy size={18} color={colors.primary} />}
              />
              <Button
                title="Copy expiry"
                variant="secondary"
                onPress={() => void copyValue(revealed.expiry, 'Expiry copied')}
                icon={<Copy size={18} color={colors.primary} />}
              />
              <Button
                title="Copy CVV"
                variant="secondary"
                onPress={() => void copyValue(revealed.cvv, 'CVV copied')}
                icon={<Copy size={18} color={colors.primary} />}
              />
              <Button
                title="Hide card details"
                variant="secondary"
                onPress={hideSecrets}
                icon={<EyeOff size={18} color={colors.primary} />}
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
        </Card>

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
            accessibilityLabel={
              card.status === 'frozen' ? 'Unfreeze card' : 'Freeze card'
            }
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
  revealedSecrets: {
    gap: spacing.sm,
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
    minHeight: 44,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 44,
  },
});
