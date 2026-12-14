import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ChevronDown,
  CreditCard as CreditCardIcon,
  Eye,
  Receipt,
  SlidersHorizontal,
  Snowflake,
  Wallet,
} from 'lucide-react-native';
import {
  colors,
  fetchCardStatement,
  fetchCardTransactions,
  fetchMyCards,
  fetchUserProfile,
  formatReferenceId,
  radius,
  setCardFrozen,
  size,
  spacing,
  toUserMessage,
  type CardStatement,
  type CardTransaction,
  type CreditCardSummary,
  type DigitalDebitCard,
  type MyCards,
} from '@davao-bank/shared';
import type { RootStackParamList } from '../../App';
import { useSettings } from '../context/SettingsContext';
import { useTotpPrompt } from '../context/PasswordPromptContext';
import { useFeatureAccounts } from '../hooks/useFeatureAccounts';
import { supabase } from '../lib/supabase';
import { retryStepUp } from '../utils/stepUpRetry';
import {
  AccountPickerSheet,
  AmountText,
  Button,
  Card,
  CreditCardFace,
  DigitalCardFace,
  EmptyState,
  FeatureScreen,
  GroupedList,
  ListHairline,
  ListRow,
  Pressable,
  Sheet,
  Skeleton,
  Text,
  useToast,
} from '../components';

/** Exact licensing disclaimer. Do not paraphrase or append a success state. */
export const APPLE_WALLET_BUTTON_LABEL = 'Add to Apple Wallet';
export const APPLE_WALLET_COPY = 'Apple Wallet will work once Davao Bank is licensed.';
export const CARDS_EMPTY_COPY = 'Your cards will appear here.';
export const CARDS_ERROR_COPY = "We couldn't load your cards.";
export const CARD_ACTIVITY_EMPTY_COPY = 'No card payments yet.';

const TEXT_MAX_SCALE = 1.4;
const SKELETON_COUNT = 2;
const MAX_VISIBLE_DOTS = 5;

type CarouselItem =
  { kind: 'debit'; card: DigitalDebitCard } | { kind: 'credit'; card: CreditCardSummary };

function readableReference(reference: string): string {
  if (!reference) return '';
  return /^db-/i.test(reference) ? reference : formatReferenceId(reference);
}

/** Server labels are readable already; strip only legacy parenthesized qualifiers. */
function friendlyActivityLabel(label: string): string {
  return label.replace(/\s*\([^)]*\)\s*$/g, '').trim();
}

export function AppleWalletInfoSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={APPLE_WALLET_BUTTON_LABEL}>
      <Text variant="body" maxFontSizeMultiplier={TEXT_MAX_SCALE}>
        {APPLE_WALLET_COPY}
      </Text>
      <View style={styles.sheetFooter}>
        <Button title="Close" onPress={onClose} variant="secondary" />
      </View>
    </Sheet>
  );
}

function QuickAction({
  label,
  icon,
  onPress,
  disabled = false,
  busy = false,
  busyLabel,
  reason,
  testID,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
  reason?: string;
  testID?: string;
}) {
  const accessibilityLabel =
    busy && busyLabel ? busyLabel : disabled && reason ? `${label}, ${reason}` : label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || busy, busy }}
      testID={testID}
      disabled={disabled || busy}
      onPress={onPress}
      style={styles.quickAction}
    >
      {icon}
      <Text
        variant="caption"
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={TEXT_MAX_SCALE}
        style={styles.quickActionLabel}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CardsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const isFocused = useIsFocused();
  const { width } = useWindowDimensions();
  const { hideBalance, confirmMoneyAction } = useSettings();
  const promptTotp = useTotpPrompt();
  const toast = useToast();
  const { accounts, accountsLoading } = useFeatureAccounts();

  const [cardholderName, setCardholderName] = useState('Davao Bank customer');
  const [cards, setCards] = useState<MyCards | null>(null);
  const [statement, setStatement] = useState<CardStatement | null>(null);
  const [transactions, setTransactions] = useState<CardTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [walletVisible, setWalletVisible] = useState(false);
  const [accountPickerVisible, setAccountPickerVisible] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);

  const carouselRef = useRef<ScrollViewInstance>(null);
  const slideWidth = Math.max(width - spacing.screenSide * 2, 1);

  const loadCards = useCallback(async (pullToRefresh = false) => {
    if (pullToRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const [cardsResult, transactionsResult] = await Promise.all([
        fetchMyCards(supabase),
        fetchCardTransactions(supabase, 20),
      ]);
      if (cardsResult.error) throw cardsResult.error;
      if (transactionsResult.error) throw transactionsResult.error;

      const nextCards = cardsResult.data;
      setCards(nextCards);
      setTransactions(transactionsResult.data ?? []);

      // The profile only supplies the cardholder name; a profile failure must
      // not hide the card list or block the cards service.
      let holder = 'Davao Bank customer';
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (authData?.user) {
          const profileResult = await fetchUserProfile(supabase, authData.user.id);
          if (!profileResult.error) {
            holder = profileResult.data?.full_name?.trim() || holder;
          }
        }
      } catch {
        // Keep the generic holder when auth or profile lookup is unavailable.
      }
      setCardholderName(holder);

      const embedded = nextCards?.statements?.[0] ?? null;
      if (embedded) {
        setStatement(embedded);
      } else if (nextCards?.credit_card?.statement_id) {
        const statementResult = await fetchCardStatement(
          supabase,
          nextCards.credit_card.statement_id
        );
        if (statementResult.error) throw statementResult.error;
        setStatement(statementResult.data);
      } else {
        setStatement(null);
      }
    } catch (err) {
      setError(toUserMessage(err, 'load'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isFocused) void loadCards();
  }, [isFocused, loadCards]);

  const openWalletSheet = useCallback(() => setWalletVisible(true), []);
  const closeWalletSheet = useCallback(() => setWalletVisible(false), []);

  const debitCards = cards?.debit_cards ?? [];
  const creditCard = cards?.credit_card ?? null;
  const statementTarget = statement && creditCard ? { statement, creditCard } : null;
  const cardsEmpty = !cards || (debitCards.length === 0 && !creditCard);
  const cardAccountIds = new Set(debitCards.map((card) => card.linked_account_id));
  const pickerAccounts = accounts.filter((account) =>
    cardAccountIds.has(account.account_id)
  );

  const slides: CarouselItem[] = [
    ...debitCards.map((card): CarouselItem => ({ kind: 'debit', card })),
    ...(creditCard ? [{ kind: 'credit' as const, card: creditCard }] : []),
  ];
  const showsDots = slides.length <= MAX_VISIBLE_DOTS;

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(slides.length - 1, 0)));
  }, [slides.length]);

  const selected = slides[activeIndex] ?? slides[0] ?? null;
  const selectedDebit = selected?.kind === 'debit' ? selected.card : null;
  // The live RPC is owner-scoped but has no card-id argument. Its server-built
  // `type` distinguishes debit merchant payments from credit bill payments, so
  // each carousel page shows only the activity that belongs to that card.
  const visibleTransactions = transactions.filter((item) =>
    selected?.kind === 'credit'
      ? item.type === 'card_payment'
      : item.type !== 'card_payment'
  );
  const selectedLabel =
    selected?.kind === 'debit'
      ? selected.card.linked_account_label || `Card •• ${selected.card.masked_last4}`
      : selected?.kind === 'credit'
        ? `Credit card •• ${selected.card.masked_last4}`
        : '';

  const onCarouselScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const page = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
      setActiveIndex(Math.max(0, Math.min(page, Math.max(slides.length - 1, 0))));
    },
    [slideWidth, slides.length]
  );

  const goToPage = useCallback(
    (index: number) => {
      setActiveIndex(index);
      carouselRef.current?.scrollTo({ x: index * slideWidth, animated: true });
    },
    [slideWidth]
  );

  const openAccountPicker = useCallback(() => setAccountPickerVisible(true), []);
  const closeAccountPicker = useCallback(() => setAccountPickerVisible(false), []);
  const selectAccount = useCallback(
    (accountId: string) => {
      const index = debitCards.findIndex((card) => card.linked_account_id === accountId);
      if (index >= 0) goToPage(index);
      setAccountPickerVisible(false);
    },
    [debitCards, goToPage]
  );
  const selectCreditCard = useCallback(() => {
    const index = slides.findIndex((item) => item.kind === 'credit');
    if (index >= 0) goToPage(index);
    setAccountPickerVisible(false);
  }, [goToPage, slides]);

  const handleFreeze = useCallback(
    async (card: DigitalDebitCard) => {
      if (card.status === 'replaced' || card.status === 'closed') return;
      const freezing = card.status !== 'frozen';
      setError(null);
      const auth = await confirmMoneyAction({
        title: freezing ? 'Freeze card' : 'Unfreeze card',
        message: freezing
          ? 'Confirm that you want to freeze this card.'
          : 'Confirm that you want to unfreeze this card.',
      });
      if (!auth.success) {
        setError(
          auth.cancelled
            ? 'Authorization cancelled. The card was not changed.'
            : auth.error || 'Authorization failed.'
        );
        return;
      }

      setBusyCardId(card.id);
      try {
        const result = await retryStepUp(
          () => setCardFrozen(supabase, card.id, freezing, card),
          promptTotp
        );
        if (result.error) throw result.error;
        const nextStatus = result.data?.status ?? (freezing ? 'frozen' : 'active');
        setCards((current) =>
          current
            ? {
                ...current,
                debit_cards: current.debit_cards.map((item) =>
                  item.id === card.id ? { ...item, status: nextStatus } : item
                ),
              }
            : current
        );
        toast.show(freezing ? 'Card frozen' : 'Card unfrozen');
      } catch (err) {
        setError(toUserMessage(err));
      } finally {
        setBusyCardId(null);
      }
    },
    [confirmMoneyAction, promptTotp, toast]
  );

  return (
    <FeatureScreen
      title="Cards"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void loadCards(true)} />
      }
    >
      <View style={styles.content}>
        {loading ? (
          <View testID="cards-loading">
            {Array.from({ length: SKELETON_COUNT }, (_, index) => (
              <Card key={index} style={styles.skeletonCard}>
                <Skeleton width="70%" height={18} />
                <Skeleton width="100%" height={14} />
              </Card>
            ))}
          </View>
        ) : null}

        {!loading && error ? (
          <View testID="cards-unavailable" style={styles.errorCard}>
            <EmptyState
              title={CARDS_ERROR_COPY}
              icon={<CreditCardIcon size={32} color={colors.textMuted} />}
              actionTitle="Try again"
              onAction={() => void loadCards()}
              scrollable={false}
            />
          </View>
        ) : null}

        {!loading && !error && cardsEmpty ? (
          <View testID="cards-empty" style={styles.errorCard}>
            <EmptyState
              title={CARDS_EMPTY_COPY}
              icon={<CreditCardIcon size={32} color={colors.textMuted} />}
              actionTitle="Try again"
              onAction={() => void loadCards()}
              scrollable={false}
            />
          </View>
        ) : null}

        {!loading && !error && !cardsEmpty && cards ? (
          <>
            <View style={styles.cardGroup}>
              <View testID="card-carousel-section" style={styles.carouselSection}>
                <ScrollView
                  ref={carouselRef}
                  testID="card-carousel"
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  scrollEventThrottle={16}
                  onScroll={onCarouselScroll}
                >
                  {slides.map((item) => (
                    <View
                      key={
                        item.kind === 'debit'
                          ? item.card.id
                          : `credit-${item.card.masked_last4}`
                      }
                      style={{ width: slideWidth }}
                    >
                      {item.kind === 'debit' ? (
                        <DigitalCardFace
                          card={item.card}
                          cardholderName={cardholderName}
                        />
                      ) : (
                        <CreditCardFace
                          card={item.card}
                          cardholderName={cardholderName}
                        />
                      )}
                    </View>
                  ))}
                </ScrollView>

                <View style={styles.carouselMeta}>
                  <View style={styles.carouselMetaText}>
                    <Text
                      testID="selected-card-label"
                      variant="bodyStrong"
                      maxFontSizeMultiplier={TEXT_MAX_SCALE}
                    >
                      {selectedLabel}
                    </Text>
                    <Text variant="caption" color={colors.textMuted} tabularNums>
                      {`Card ${activeIndex + 1} of ${slides.length}`}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose account"
                    accessibilityState={{ disabled: accountsLoading }}
                    testID="card-choose-account"
                    disabled={accountsLoading}
                    feedbackType="highlight"
                    onPress={openAccountPicker}
                    style={styles.chooseAccountButton}
                  >
                    <ChevronDown size={16} color={colors.primary} />
                    <Text
                      variant="caption"
                      color={colors.primary}
                      maxFontSizeMultiplier={TEXT_MAX_SCALE}
                    >
                      Choose account
                    </Text>
                  </Pressable>
                </View>

                {showsDots ? (
                  <View testID="card-carousel-dots" style={styles.dots}>
                    {slides.map((item, index) => (
                      <Pressable
                        key={
                          item.kind === 'debit'
                            ? item.card.id
                            : `credit-dot-${item.card.masked_last4}`
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Go to card ${index + 1}`}
                        accessibilityState={{ selected: index === activeIndex }}
                        onPress={() => goToPage(index)}
                        style={styles.dotHitArea}
                      >
                        <View
                          style={[styles.dot, index === activeIndex && styles.dotActive]}
                        />
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>

              {selectedDebit ? (
                <View testID="card-quick-actions" style={styles.quickActions}>
                  <QuickAction
                    label="Show details"
                    testID="card-action-details"
                    icon={<Eye size={20} color={colors.primary} />}
                    onPress={() =>
                      navigation.navigate('CardDetail', {
                        card: selectedDebit,
                        focus: 'details',
                      })
                    }
                  />
                  <QuickAction
                    label="Freeze"
                    testID="card-action-freeze"
                    icon={<Snowflake size={20} color={colors.primary} />}
                    busy={busyCardId === selectedDebit.id}
                    busyLabel="Freezing card…"
                    onPress={() => void handleFreeze(selectedDebit)}
                  />
                  <QuickAction
                    label="Limits"
                    testID="card-action-limits"
                    icon={<SlidersHorizontal size={20} color={colors.primary} />}
                    onPress={() =>
                      navigation.navigate('CardDetail', {
                        card: selectedDebit,
                        focus: 'limits',
                      })
                    }
                  />
                  <QuickAction
                    label="Wallet"
                    testID="card-action-wallet"
                    icon={<Wallet size={20} color={colors.blueText} />}
                    onPress={openWalletSheet}
                  />
                </View>
              ) : selected?.kind === 'credit' ? (
                <View testID="credit-quick-actions" style={styles.quickActions}>
                  <QuickAction
                    label="View statement"
                    testID="card-action-statement"
                    icon={<Receipt size={20} color={colors.blueText} />}
                    disabled={!statementTarget}
                    reason="no statement available"
                    onPress={() =>
                      statementTarget &&
                      navigation.navigate('CardStatement', statementTarget)
                    }
                  />
                  <QuickAction
                    label="Wallet"
                    testID="card-action-wallet"
                    icon={<Wallet size={20} color={colors.blueText} />}
                    onPress={openWalletSheet}
                  />
                </View>
              ) : null}
            </View>

            {selected?.kind === 'credit' && creditCard ? (
              <View testID="credit-card-summary">
                <Card style={styles.creditCard}>
                  <Text variant="h2">Credit card</Text>
                  <SummaryRow
                    label="Amount due"
                    amountCentavos={creditCard.amount_due_cents}
                    hidden={hideBalance}
                  />
                  <SummaryRow
                    label="Available credit"
                    amountCentavos={creditCard.available_credit_cents}
                    hidden={hideBalance}
                  />
                  <SummaryRow
                    label="Credit limit"
                    amountCentavos={creditCard.credit_limit_cents}
                    hidden={hideBalance}
                  />
                </Card>
              </View>
            ) : null}

            <Text variant="h2" style={styles.sectionTitle}>
              Card activity
            </Text>
            {visibleTransactions.length === 0 ? (
              <View testID="card-activity-empty">
                <EmptyState
                  title={CARD_ACTIVITY_EMPTY_COPY}
                  icon={<Receipt size={32} color={colors.textMuted} />}
                  scrollable={false}
                />
              </View>
            ) : (
              <GroupedList testID="card-activity-list">
                {visibleTransactions.map((item, index) => (
                  <React.Fragment key={item.id || `${item.reference}-${index}`}>
                    {index > 0 ? <ListHairline /> : null}
                    <ListRow
                      title={friendlyActivityLabel(item.label)}
                      subtitle={readableReference(item.reference)}
                      rightElement={
                        <AmountText
                          amountCentavos={item.amount_cents}
                          hidden={hideBalance}
                          variant="bodyStrong"
                        />
                      }
                    />
                  </React.Fragment>
                ))}
              </GroupedList>
            )}
          </>
        ) : null}
      </View>
      <AppleWalletInfoSheet visible={walletVisible} onClose={closeWalletSheet} />
      <AccountPickerSheet
        visible={accountPickerVisible}
        accounts={pickerAccounts}
        selectedAccountId={selectedDebit?.linked_account_id ?? null}
        hideBalance={hideBalance}
        onSelect={selectAccount}
        onClose={closeAccountPicker}
        loading={accountsLoading}
        creditCard={
          creditCard
            ? {
                label: `Credit card •• ${creditCard.masked_last4}`,
                selected: selected?.kind === 'credit',
              }
            : null
        }
        onSelectCreditCard={selectCreditCard}
      />
    </FeatureScreen>
  );
}

function SummaryRow({
  label,
  amountCentavos,
  hidden,
}: {
  label: string;
  amountCentavos: number;
  hidden: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text
        variant="body"
        color={colors.textSecondary}
        maxFontSizeMultiplier={TEXT_MAX_SCALE}
      >
        {label}
      </Text>
      <AmountText amountCentavos={amountCentavos} hidden={hidden} variant="bodyStrong" />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  cardGroup: {
    gap: spacing.sm,
  },
  carouselSection: {
    gap: spacing.md,
  },
  carouselMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  carouselMetaText: {
    flex: 1,
    gap: spacing.xs,
  },
  chooseAccountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: size.touch,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  dotHitArea: {
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 20,
    backgroundColor: colors.primary,
  },
  quickActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quickAction: {
    flex: 1,
    minWidth: 0,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  quickActionLabel: {
    textAlign: 'center',
  },
  sectionTitle: {
    marginTop: spacing.sm,
  },
  skeletonCard: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  errorCard: {
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  creditCard: {
    gap: spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sheetFooter: {
    marginTop: spacing.lg,
  },
});
