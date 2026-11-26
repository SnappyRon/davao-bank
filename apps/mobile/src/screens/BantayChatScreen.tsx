import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Image,
  Keyboard,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronRight, Info, MessageCircle, Send, Trash2 } from 'lucide-react-native';
import Reanimated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {
  colors,
  elevation,
  motion,
  radius,
  size,
  spacing,
  normalizeBantayChatMessage,
  type BantayChatActionId,
  type BantayChatCard,
  type BantayChatNotice,
  type BantayChatSource,
  type BantayChatStepId,
} from '@davao-bank/shared';
import type { RootStackParamList } from '../../App';
import { MASCOT_BANTAY } from '../assets/illustrations';
import {
  BantayChatCards,
  Button,
  Card,
  Chip,
  FeatureScreen,
  Pressable,
  Sheet,
  Text,
  TextField,
} from '../components';
import { bantayChatClient } from '../lib/bantayChatClient';
import { getIsOffline, subscribeNetworkStatus } from '../lib/networkStatus';
import { useConfirmSheet } from '../hooks/useConfirmSheet';

const TEXT_SCALE = 1.4;
const FIVE_MINUTES_MS = 5 * 60 * 1000;
const BOTTOM_EPSILON = 48;
const FALLBACK_FOOTER_HEIGHT = size.control + spacing.base * 2;

/** Exact copy from spec §7.2 (and §3.4 for the fallback). */
export const CHAT_DISCLAIMER =
  "Bantay AI can make mistakes. It can't move money or change your account.";
export const CHAT_INFO_COPY = `${CHAT_DISCLAIMER} I only use your own masked account details and approved guides. Never share codes, passwords or card numbers here.`;
export const CHAT_OFFLINE_COPY = "You're offline. Reconnect to keep chatting.";
export const CHAT_DAILY_LIMIT_COPY =
  "You've reached today's chat limit. Try again tomorrow.";
export const CHAT_MINUTE_LIMIT_COPY =
  "You've reached the chat limit for this minute. Try again in a moment.";
export const CHAT_CLEAR_FAILURE_COPY = "Couldn't clear chat. Try again.";
export const CHAT_SOURCE_CAPTION = "Answer from Bantay's guide";
export const CHAT_CARD_SOURCE_TAG = 'Your account data';
export const CHAT_ALERTS_SOURCE_TAG = 'Checked: your security alerts';
export const CHAT_FALLBACK_COPY =
  "I can't answer that right now. You can check Bantay for your security, or try again in a moment.";
export const CHAT_NO_GUIDE_COPY =
  "I don't have a guide for that. You can contact support for help.";
export const CHAT_OUT_OF_SCOPE_COPY =
  'I can only help with Davao Bank security and how the app works. You can ask me about Bantay, limits, devices or app features.';
export const CHAT_SEND_FAILURE_COPY = "Couldn't send. Try again.";
export const CHAT_CLEARED_COPY = 'Chat cleared';
export const CHAT_PLACEHOLDER = 'Ask Bantay about your account security…';
export const CHAT_MESSAGE_LABEL = 'Message Bantay';
export const CHAT_WELCOME_TITLE = "Hi, I'm Bantay.";
export const CHAT_WELCOME_BODY = 'Ask about your security, limits, or how the app works.';
export const CHAT_ABOUT_LABEL = 'About this chat';
export const CHAT_SHOW_MORE_LABEL = 'Show more';
export const CHAT_SHOW_LESS_LABEL = 'Show less';
export const CHAT_TRY_AGAIN_LABEL = 'Try again';
export const CHAT_NEW_MESSAGE_LABEL = 'New message ↓';
export const CHAT_MINUTE_RETRY_READY_COPY = 'You can send again.';
export const CHAT_MINUTE_WINDOW_MS = 60 * 1000;

export function formatBantayChatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** The only place progress ids become human words (captain contract §8Q). */
export const CHAT_STEP_LABELS: Record<BantayChatStepId, string> = {
  reading_alerts: 'Checking your recent security alerts…',
  checking_guide: "Looking in Bantay's guide…",
  writing: 'Writing an answer…',
  checking_activity: 'Checking your recent activity…',
  checking_spending: "Adding up this month's spending…",
  checking_limits: 'Checking your daily limit…',
  checking_balance: 'Getting your balance…',
};

/** Curated welcome questions from the frozen §7.2 set, in spec order. */
export const CHAT_WELCOME_QUESTIONS: readonly string[] = [
  'Why was my payment checked?',
  "What's my daily limit?",
  'How do I turn on two-step?',
  'How do I hide my balance?',
];

/** The complete UI map: every allow-listed action has one fixed destination. */
export const CHAT_ACTION_LABELS: Record<BantayChatActionId, string> = {
  open_bantay: 'Open Bantay',
  open_profile_security: 'Security settings',
  open_transfer: 'Send money',
  open_activity: 'See activity',
  open_bills: 'Pay bills',
  open_schedules: 'Scheduled payments',
  open_support: 'Contact support',
  open_change_password: 'Change password',
};

type ChatMessageStatus = 'sending' | 'sent' | 'failed';
type ChatLimit = 'none' | 'minute' | 'daily';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  detail?: string;
  question?: string;
  status?: ChatMessageStatus;
  source?: BantayChatSource;
  actions?: BantayChatActionId[];
  steps?: BantayChatStepId[];
  cards?: BantayChatCard[];
  notice?: BantayChatNotice;
  createdAt: number;
  detailExpanded?: boolean;
}

interface SourceTagInput {
  cards?: readonly BantayChatCard[];
  source?: BantayChatSource;
  steps?: readonly BantayChatStepId[];
}

/**
 * At most one caption, chosen only from the server-provided source. Steps (and
 * `used_steps`) are progress/attribution data; they never imply a caption.
 */
export function formatBantayChatSourceTag(input: SourceTagInput): string | null {
  if (input.source === 'card') return CHAT_CARD_SOURCE_TAG;
  if (input.source === 'article') return CHAT_SOURCE_CAPTION;
  return null;
}

function splitChatSentences(text: string): string[] {
  return (
    text
      .match(/[^.!?]+[.!?]*/g)
      ?.map((sentence) => sentence.trim())
      .filter(Boolean) ?? []
  );
}

/**
 * The visible lead is the first sentence, capped at 25 words. Everything else
 * stays in the reply but is revealed only through Show more.
 */
export function splitBantayChatLead(reply: string): { lead: string; rest: string } {
  const text = reply.trim();
  if (!text) return { lead: '', rest: '' };
  const sentences = splitChatSentences(text);
  if (!sentences.length) return { lead: text, rest: '' };

  const first = sentences[0];
  const words = first.split(/\s+/).filter(Boolean);
  if (words.length <= 25) {
    return { lead: first, rest: sentences.slice(1).join(' ') };
  }
  return {
    lead: words.slice(0, 25).join(' '),
    rest: [words.slice(25).join(' '), ...sentences.slice(1)].filter(Boolean).join(' '),
  };
}

export function formatBantayChatDetail(detail?: string): string[] {
  if (!detail) return [];
  const lines = detail.includes('\n') ? detail.split('\n') : splitChatSentences(detail);
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('•')) return trimmed.slice(1).trim();
      if (trimmed.startsWith('-')) return trimmed.slice(1).trim();
      return trimmed;
    })
    .filter(Boolean)
    .slice(0, 3);
}

function manilaDayKey(timestamp: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(timestamp));
}

export function isSameChatDay(first: number, second: number): boolean {
  return manilaDayKey(first) === manilaDayKey(second);
}

export function formatChatDayLabel(timestamp: number, now: number = Date.now()): string {
  if (isSameChatDay(timestamp, now)) return 'Today';
  if (isSameChatDay(timestamp, now - 24 * 60 * 60 * 1000)) return 'Yesterday';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
  }).format(new Date(timestamp));
}

export function formatChatTime(timestamp: number): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(timestamp));
}

export function shouldShowChatTime(timestamp: number, previous?: number): boolean {
  if (previous === undefined) return true;
  return Math.abs(timestamp - previous) >= FIVE_MINUTES_MS;
}

function announce(message: string): void {
  if (typeof AccessibilityInfo.announceForAccessibility === 'function') {
    AccessibilityInfo.announceForAccessibility(message);
  }
}

function previousUserTimestamp(
  messages: readonly ChatMessage[],
  index: number
): number | undefined {
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (messages[cursor].role === 'user') return messages[cursor].createdAt;
  }
  return undefined;
}

/** Skip the current user cell when the message is its assistant answer. */
function previousExchangeUserTimestamp(
  messages: readonly ChatMessage[],
  index: number
): number | undefined {
  let skippedCurrentExchange = false;
  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (messages[cursor].role !== 'user') continue;
    if (messages[index].role === 'assistant' && !skippedCurrentExchange) {
      skippedCurrentExchange = true;
      continue;
    }
    return messages[cursor].createdAt;
  }
  return undefined;
}

function hasAssistantReply(messages: readonly ChatMessage[], index: number): boolean {
  return messages[index + 1]?.role === 'assistant';
}

export function BantayChatScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const { showConfirmation, confirmSheet } = useConfirmSheet();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [limit, setLimit] = useState<ChatLimit>('none');
  const [minuteRetryAt, setMinuteRetryAt] = useState<number | null>(null);
  const [minuteRemaining, setMinuteRemaining] = useState(0);
  const [clearFailed, setClearFailed] = useState(false);
  const [supportVisible, setSupportVisible] = useState(false);
  const [infoVisible, setInfoVisible] = useState(false);
  const [activity, setActivity] = useState<{
    id: string;
    step: BantayChatStepId;
  } | null>(null);
  const [footerHeight, setFooterHeight] = useState(FALLBACK_FOOTER_HEIGHT);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showNewMessagePill, setShowNewMessagePill] = useState(false);

  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const atBottomRef = useRef(true);
  const scrollSignalRef = useRef<string | null>(null);
  const counterRef = useRef(0);
  const sessionIdRef = useRef<string | undefined>(undefined);
  const lastQuestionRef = useRef<string | undefined>(undefined);
  const announcedRef = useRef<string | null>(null);
  const announcedStepRef = useRef<BantayChatStepId | null>(null);
  const pulse = useSharedValue(1);

  const announceOnce = useCallback((key: string, message: string) => {
    if (announcedRef.current === key) return;
    announcedRef.current = key;
    announce(message);
  }, []);

  const scrollToBottom = useCallback((animated = true) => {
    scrollViewRef.current?.scrollToEnd({ animated });
  }, []);

  const handleFooterLayout = useCallback((event: LayoutChangeEvent) => {
    setFooterHeight(event.nativeEvent.layout.height);
  }, []);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const distance =
      (contentSize?.height ?? layoutMeasurement.height) -
      (contentOffset.y + layoutMeasurement.height);
    const atBottom = distance <= BOTTOM_EPSILON;
    atBottomRef.current = atBottom;
    if (atBottom) setShowNewMessagePill(false);
  }, []);

  const dismissNewMessagePill = useCallback(() => {
    atBottomRef.current = true;
    setShowNewMessagePill(false);
    scrollToBottom(!reduceMotion);
  }, [reduceMotion, scrollToBottom]);

  // FeatureScreen translates the composer with Reanimated's keyboard height;
  // keep the newest line in view on both keyboard transitions instead of
  // leaving a stale scroll offset.
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const sync = () => {
      if (atBottomRef.current) scrollToBottom(false);
    };
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      sync();
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
      sync();
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToBottom]);

  // The list's bottom inset changes with the keyboard; scroll again after the
  // new layout commits so the last bubble clears the composer.
  useEffect(() => {
    if (keyboardHeight > 0 && atBottomRef.current) scrollToBottom(false);
  }, [keyboardHeight, scrollToBottom]);

  // A taller four-line composer changes the measured footer; keep the last
  // message above it while the customer is already at the bottom.
  useEffect(() => {
    if (atBottomRef.current) scrollToBottom(false);
  }, [footerHeight, scrollToBottom]);

  useEffect(() => {
    const last = messages[messages.length - 1];
    const signal = [messages.length, last?.status ?? '', activity?.step ?? 'idle'].join(
      '|'
    );
    if (scrollSignalRef.current === signal) return;
    const isInitialRender = scrollSignalRef.current === null;
    scrollSignalRef.current = signal;
    if (isInitialRender) return;
    if (atBottomRef.current) {
      scrollToBottom(!reduceMotion);
      setShowNewMessagePill(false);
    } else {
      setShowNewMessagePill(true);
    }
  }, [activity, messages, reduceMotion, scrollToBottom]);

  useEffect(() => {
    if (minuteRetryAt === null) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((minuteRetryAt - Date.now()) / 1000));
      setMinuteRemaining(remaining);
      if (remaining > 0) return;
      setMinuteRetryAt(null);
      setLimit((current) => (current === 'minute' ? 'none' : current));
      announcedRef.current = null;
      announce(CHAT_MINUTE_RETRY_READY_COPY);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [minuteRetryAt]);

  useEffect(() => {
    const unsubscribe = subscribeNetworkStatus((isOfflineNow) => {
      if (!isOfflineNow) {
        setOffline(false);
        announcedRef.current = null;
      }
    });
    if (!getIsOffline()) setOffline(false);
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!activity || reduceMotion) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withTiming(0.55, {
        duration: motion.duration.medium,
        easing: Easing.bezier(0.2, 0, 0, 1),
      }),
      -1,
      true
    );
  }, [activity, pulse, reduceMotion]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const sendMessage = useCallback(
    async (text: string, retryId?: string, bypass = false) => {
      const message = normalizeBantayChatMessage(text);
      if (!message) return;
      if (!bypass && (busy || offline || limit !== 'none')) return;

      const id = retryId ?? `user-${++counterRef.current}`;
      lastQuestionRef.current = message;
      setBusy(true);
      setActivity({ id, step: 'writing' });
      announcedStepRef.current = 'writing';
      announce(CHAT_STEP_LABELS.writing);
      setMessages((previous) =>
        retryId
          ? previous.map((item) =>
              item.id === retryId ? { ...item, status: 'sending' } : item
            )
          : [
              ...previous,
              {
                id,
                role: 'user',
                text: message,
                status: 'sending',
                createdAt: Date.now(),
              },
            ]
      );

      const result = await bantayChatClient.sendStreaming(
        { message, session_id: sessionIdRef.current },
        (step) => {
          // Defence in depth: never render or announce an unrecognised id.
          if (!(step in CHAT_STEP_LABELS)) return;
          setActivity((current) => (current?.id === id ? { id, step } : current));
          if (announcedStepRef.current !== step) {
            announcedStepRef.current = step;
            announce(CHAT_STEP_LABELS[step]);
          }
        }
      );
      setBusy(false);
      setActivity(null);

      if (result.ok) {
        const response = result.data;
        sessionIdRef.current = response.session_id;
        setOffline(false);
        const daily = response.quota_remaining === 0;
        const answer = daily ? CHAT_DAILY_LIMIT_COPY : response.reply;
        setMessages((previous) => [
          ...previous.map((item) =>
            item.id === id ? { ...item, status: 'sent' as const } : item
          ),
          {
            id: `assistant-${++counterRef.current}`,
            role: 'assistant',
            text: answer,
            detail: daily ? undefined : response.detail,
            source: daily ? undefined : response.source,
            actions: daily ? [] : response.actions,
            steps: result.steps,
            cards: response.cards,
            notice: response.notice,
            question: message,
            status: 'sent',
            createdAt: Date.now(),
          },
        ]);
        if (!retryId && draft === message) setDraft('');
        setMinuteRetryAt(null);
        setMinuteRemaining(0);
        const notice = response.notice;
        if (daily) {
          setLimit('daily');
          if (notice) announce(`${notice.title}. ${notice.body}`);
          announceOnce('daily', CHAT_DAILY_LIMIT_COPY);
        } else {
          setLimit('none');
          announcedRef.current = null;
          announce(notice ? `${notice.title}. ${notice.body} ${answer}` : answer);
        }
        return;
      }

      const inlineFailure = result.reason === 'invalid' || result.reason === 'server';
      if (inlineFailure) announceOnce('send-failed', CHAT_SEND_FAILURE_COPY);
      let limitAnswer: string | null = null;
      if (result.reason === 'rate_limited') {
        setLimit('minute');
        setMinuteRetryAt(Date.now() + CHAT_MINUTE_WINDOW_MS);
        setMinuteRemaining(Math.ceil(CHAT_MINUTE_WINDOW_MS / 1000));
        limitAnswer = CHAT_MINUTE_LIMIT_COPY;
        announceOnce('minute', CHAT_MINUTE_LIMIT_COPY);
      } else if (result.reason === 'daily_limit') {
        setMinuteRetryAt(null);
        setMinuteRemaining(0);
        setLimit('daily');
        limitAnswer = CHAT_DAILY_LIMIT_COPY;
        announceOnce('daily', CHAT_DAILY_LIMIT_COPY);
      } else if (result.reason === 'offline') {
        setOffline(true);
        announceOnce('offline', CHAT_OFFLINE_COPY);
      }

      setMessages((previous) => [
        ...previous.map((item) =>
          item.id === id
            ? { ...item, status: inlineFailure ? ('failed' as const) : ('sent' as const) }
            : item
        ),
        ...(limitAnswer
          ? [
              {
                id: `assistant-limit-${++counterRef.current}`,
                role: 'assistant' as const,
                text: limitAnswer,
                actions: [],
                steps: result.steps,
                question: message,
                status: 'sent' as const,
                createdAt: Date.now(),
              },
            ]
          : []),
      ]);
    },
    [announceOnce, busy, draft, limit, offline]
  );

  const retryLastQuestion = useCallback(() => {
    if (lastQuestionRef.current)
      void sendMessage(lastQuestionRef.current, undefined, true);
  }, [sendMessage]);

  const performClear = useCallback(async () => {
    const sessionId = sessionIdRef.current;
    if (!sessionId) {
      setMessages([]);
      setMinuteRetryAt(null);
      setMinuteRemaining(0);
      announce(CHAT_CLEARED_COPY);
      return;
    }
    const cleared = await bantayChatClient.clear(sessionId);
    if (!cleared) {
      setClearFailed(true);
      announceOnce('clear-failed', CHAT_CLEAR_FAILURE_COPY);
      return;
    }
    sessionIdRef.current = undefined;
    setMessages([]);
    setClearFailed(false);
    setLimit('none');
    setMinuteRetryAt(null);
    setMinuteRemaining(0);
    announcedRef.current = null;
    announce(CHAT_CLEARED_COPY);
  }, [announceOnce]);

  const handleAction = useCallback(
    (action: BantayChatActionId) => {
      switch (action) {
        case 'open_bantay':
          navigation.navigate('BantaySecurity');
          break;
        case 'open_profile_security':
          navigation.navigate('Tabs', { screen: 'ProfileTab' });
          break;
        case 'open_transfer':
          navigation.navigate('Transfer');
          break;
        case 'open_activity':
          navigation.navigate('Tabs', { screen: 'ActivityTab' });
          break;
        case 'open_bills':
          navigation.navigate('PayBills');
          break;
        case 'open_schedules':
          navigation.navigate('ScheduledPayments');
          break;
        case 'open_support':
          setSupportVisible(true);
          break;
        case 'open_change_password':
          navigation.navigate('ChangePassword');
          break;
      }
    },
    [navigation]
  );

  const limitCopy =
    limit === 'daily'
      ? CHAT_DAILY_LIMIT_COPY
      : limit === 'minute'
        ? `${CHAT_MINUTE_LIMIT_COPY} You can send again in ${formatBantayChatCountdown(
            minuteRemaining
          )}.`
        : null;
  const trimmedDraft = draft.trim();
  const sendDisabled =
    !trimmedDraft || trimmedDraft.length > 500 || busy || offline || limit !== 'none';
  const assistantMaxWidth = useMemo(
    () => Math.min(360, Math.max(200, width - 2 * spacing.screenSide - 24 - spacing.sm)),
    [width]
  );
  const userMaxWidth = useMemo(() => Math.min(320, width * 0.8), [width]);
  const hasHistory = messages.length > 0;

  const renderSourceTag = (tag: string, afterCards: boolean) => (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={tag}
      style={afterCards ? styles.sourceTagAfterCards : undefined}
      testID={afterCards ? 'bantay-chat-source' : undefined}
    >
      <Text variant="caption" color={colors.textMuted} maxFontSizeMultiplier={TEXT_SCALE}>
        {tag}
      </Text>
    </View>
  );

  return (
    <FeatureScreen
      title="Bantay chat"
      onBack={() => navigation.goBack()}
      scrollViewRef={scrollViewRef}
      scrollViewTestID="bantay-chat-scroll"
      onScrollViewScroll={handleScroll}
      footerOnLayout={handleFooterLayout}
      footerTestID="bantay-chat-footer"
      contentContainerStyle={styles.scrollContent}
      trailingAction={
        <View style={styles.headerActions}>
          {hasHistory ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={CHAT_ABOUT_LABEL}
              feedbackType="highlight"
              onPress={() => setInfoVisible(true)}
              style={styles.headerAction}
              testID="bantay-chat-about"
            >
              <Info size={20} color={colors.ink} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear chat"
            feedbackType="highlight"
            onPress={() =>
              showConfirmation({
                title: 'Clear this chat?',
                message: 'Your chat messages will be removed.',
                confirmLabel: 'Clear chat',
                cancelLabel: 'Cancel',
                destructive: true,
                onConfirm: () => {
                  void performClear();
                },
              })
            }
            style={styles.headerAction}
            testID="bantay-chat-clear"
          >
            <Trash2 size={20} color={colors.ink} />
          </Pressable>
        </View>
      }
      footer={
        <View style={styles.footerStack}>
          {showNewMessagePill ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={CHAT_NEW_MESSAGE_LABEL}
              feedbackType="highlight"
              onPress={dismissNewMessagePill}
              style={styles.newMessagePill}
              testID="bantay-chat-new-message"
            >
              <Text
                variant="label"
                color={colors.primary}
                maxFontSizeMultiplier={TEXT_SCALE}
              >
                {CHAT_NEW_MESSAGE_LABEL}
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.composerStack}>
            {offline ? (
              <View
                style={styles.offlineBanner}
                accessibilityLiveRegion="polite"
                testID="bantay-chat-offline"
              >
                <Text
                  variant="caption"
                  color={colors.orangeText}
                  style={styles.offlineCopy}
                  maxFontSizeMultiplier={TEXT_SCALE}
                >
                  {CHAT_OFFLINE_COPY}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={CHAT_TRY_AGAIN_LABEL}
                  feedbackType="highlight"
                  onPress={retryLastQuestion}
                  style={styles.retryButton}
                >
                  <Text
                    variant="label"
                    color={colors.primary}
                    maxFontSizeMultiplier={TEXT_SCALE}
                  >
                    {CHAT_TRY_AGAIN_LABEL}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.composerRow}>
              {limitCopy ? (
                <View
                  style={styles.limitComposer}
                  accessibilityLiveRegion="polite"
                  testID="bantay-chat-limit"
                >
                  <Text
                    variant="caption"
                    color={colors.textMuted}
                    maxFontSizeMultiplier={TEXT_SCALE}
                  >
                    {limitCopy}
                  </Text>
                </View>
              ) : (
                <View style={styles.inputSlot} testID="bantay-chat-input-slot">
                  <TextField
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={CHAT_PLACEHOLDER}
                    accessibilityLabel={CHAT_MESSAGE_LABEL}
                    accessibilityRole="textbox"
                    maxFontSizeMultiplier={TEXT_SCALE}
                    maxLength={500}
                    editable={!busy}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    containerStyle={styles.inputContainer}
                    style={styles.input}
                  />
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send message"
                accessibilityState={{ disabled: sendDisabled }}
                disabled={sendDisabled}
                feedbackType="none"
                onPress={() => void sendMessage(draft)}
                style={[styles.sendButton, sendDisabled && styles.sendButtonDisabled]}
                testID="bantay-chat-send"
              >
                <Send
                  size={20}
                  color={sendDisabled ? colors.textMuted : colors.textInverse}
                />
              </Pressable>
            </View>
            {draft.length > 450 ? (
              <Text
                variant="caption"
                color={colors.textMuted}
                align="right"
                maxFontSizeMultiplier={TEXT_SCALE}
              >
                {draft.length}/500
              </Text>
            ) : null}
          </View>
        </View>
      }
    >
      <View style={styles.body} testID="bantay-chat-messages">
        <View style={styles.disclaimerRow} testID="bantay-chat-disclaimer">
          <Text
            variant="caption"
            color={colors.textSecondary}
            align="center"
            maxFontSizeMultiplier={TEXT_SCALE}
          >
            {CHAT_DISCLAIMER}
          </Text>
        </View>
        {clearFailed ? (
          <View
            style={styles.inlineBanner}
            accessibilityLiveRegion="polite"
            testID="bantay-chat-clear-failed"
          >
            <Text
              variant="caption"
              color={colors.redText}
              style={styles.inlineCopy}
              maxFontSizeMultiplier={TEXT_SCALE}
            >
              {CHAT_CLEAR_FAILURE_COPY}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={CHAT_TRY_AGAIN_LABEL}
              feedbackType="highlight"
              onPress={() => void performClear()}
              style={styles.retryButton}
            >
              <Text
                variant="label"
                color={colors.primary}
                maxFontSizeMultiplier={TEXT_SCALE}
              >
                {CHAT_TRY_AGAIN_LABEL}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {!hasHistory ? (
          <View style={styles.welcomeCard} testID="bantay-chat-welcome">
            <Card style={styles.welcomeSurface} variant="elevated">
              <Image
                source={MASCOT_BANTAY}
                style={styles.welcomeAvatar}
                accessible={false}
                resizeMode="contain"
              />
              <Text variant="title" color={colors.ink} maxFontSizeMultiplier={TEXT_SCALE}>
                {CHAT_WELCOME_TITLE}
              </Text>
              <Text
                variant="body"
                color={colors.textSecondary}
                maxFontSizeMultiplier={TEXT_SCALE}
              >
                {CHAT_WELCOME_BODY}
              </Text>
              <View style={styles.welcomeQuestions}>
                {CHAT_WELCOME_QUESTIONS.map((question) => (
                  <Chip
                    key={question}
                    label={question}
                    maxFontSizeMultiplier={TEXT_SCALE}
                    style={width <= 360 ? styles.welcomeChipFull : undefined}
                    onPress={() => void sendMessage(question)}
                  />
                ))}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={CHAT_ABOUT_LABEL}
                feedbackType="highlight"
                onPress={() => setInfoVisible(true)}
                style={styles.welcomeInfo}
                testID="bantay-chat-welcome-about"
              >
                <Text
                  variant="label"
                  color={colors.primary}
                  maxFontSizeMultiplier={TEXT_SCALE}
                >
                  {CHAT_ABOUT_LABEL}
                </Text>
              </Pressable>
            </Card>
          </View>
        ) : null}

        {messages.map((message, index) => {
          const previousAt = previousUserTimestamp(messages, index);
          const previousExchangeAt = previousExchangeUserTimestamp(messages, index);
          const exchangeAt =
            message.role === 'assistant'
              ? (previousAt ?? message.createdAt)
              : message.createdAt;
          const showsOwnTime =
            message.role === 'assistant' ||
            message.status === 'failed' ||
            !hasAssistantReply(messages, index);
          const showDay =
            message.role === 'user' &&
            (previousAt === undefined || !isSameChatDay(previousAt, message.createdAt));
          const showTime =
            showsOwnTime && shouldShowChatTime(exchangeAt, previousExchangeAt);
          const dayLabel = formatChatDayLabel(exchangeAt);
          const fullTimeLabel = `${dayLabel} at ${formatChatTime(exchangeAt)}`;
          const timeLabel = showTime ? fullTimeLabel : null;

          if (message.role === 'user') {
            return (
              <React.Fragment key={message.id}>
                {showDay ? (
                  <Text
                    variant="caption"
                    color={colors.textMuted}
                    align="center"
                    style={styles.daySeparator}
                    accessibilityRole="text"
                    maxFontSizeMultiplier={TEXT_SCALE}
                  >
                    {dayLabel}
                  </Text>
                ) : null}
                <View style={styles.userRow}>
                  <View style={[styles.userColumn, { maxWidth: userMaxWidth }]}>
                    <View
                      style={styles.userBubble}
                      accessible
                      accessibilityLabel={`You said: ${message.text}`}
                    >
                      <Text
                        variant="body"
                        color={colors.ink}
                        maxFontSizeMultiplier={TEXT_SCALE}
                      >
                        {message.text}
                      </Text>
                    </View>
                    {message.status === 'failed' ? (
                      <View style={styles.failedRow}>
                        <Text
                          variant="caption"
                          color={colors.redText}
                          maxFontSizeMultiplier={TEXT_SCALE}
                        >
                          {CHAT_SEND_FAILURE_COPY}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Retry message"
                          feedbackType="highlight"
                          onPress={() => void sendMessage(message.text, message.id, true)}
                          style={styles.retryButton}
                        >
                          <Text
                            variant="label"
                            color={colors.primary}
                            maxFontSizeMultiplier={TEXT_SCALE}
                          >
                            {CHAT_TRY_AGAIN_LABEL}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                    {timeLabel ? (
                      <Text
                        accessibilityRole="text"
                        accessibilityLabel={timeLabel}
                        variant="caption"
                        color={colors.textMuted}
                        style={styles.timeCaption}
                        testID="bantay-chat-time"
                        maxFontSizeMultiplier={TEXT_SCALE}
                      >
                        {formatChatTime(exchangeAt)}
                      </Text>
                    ) : null}
                    {activity?.id === message.id ? (
                      <View
                        style={styles.activityRow}
                        accessible
                        accessibilityLabel={CHAT_STEP_LABELS[activity.step]}
                        accessibilityLiveRegion="polite"
                        testID="bantay-chat-activity"
                      >
                        <Reanimated.View style={reduceMotion ? undefined : pulseStyle}>
                          <Image
                            source={MASCOT_BANTAY}
                            style={styles.avatar}
                            accessible={false}
                            resizeMode="contain"
                          />
                        </Reanimated.View>
                        {reduceMotion ? (
                          <View
                            style={styles.staticDot}
                            testID="bantay-chat-activity-dot"
                            accessible={false}
                          />
                        ) : null}
                        <Text
                          variant="caption"
                          color={colors.textMuted}
                          maxFontSizeMultiplier={TEXT_SCALE}
                        >
                          {CHAT_STEP_LABELS[activity.step]}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </React.Fragment>
            );
          }

          const sourceTag = formatBantayChatSourceTag(message);
          const { lead, rest } = splitBantayChatLead(message.text);
          const detailLines = formatBantayChatDetail(message.detail);
          const showMore = detailLines.length > 0;
          const expanded = Boolean(message.detailExpanded);
          const hasCards = Boolean(message.cards?.length);
          const actionItems: Array<{
            key: string;
            label: string;
            onPress: () => void;
          }> = [];
          if (message.source === 'fallback') {
            // A fallback has exactly one control: retry. Never combine it with
            // an action or inject one the server did not send.
            actionItems.push({
              key: 'ui-retry',
              label: CHAT_TRY_AGAIN_LABEL,
              onPress: () => void sendMessage(message.question ?? message.text),
            });
          } else {
            // All other answers show at most one server-provided action.
            (message.actions ?? []).slice(0, 1).forEach((action) => {
              actionItems.push({
                key: action,
                label: CHAT_ACTION_LABELS[action],
                onPress: () => handleAction(action),
              });
            });
          }

          // A-08: the bubble is a visual container only. Its text, source,
          // cards, toggles, actions and time are separate screen-reader stops,
          // so card content is never swallowed by one combined label.
          const answerLabel = `Bantay says: ${message.text}`;

          return (
            <View style={styles.assistantRow} key={message.id}>
              <Image
                source={MASCOT_BANTAY}
                style={styles.avatar}
                accessible={false}
                resizeMode="contain"
              />
              <View style={[styles.assistantColumn, { maxWidth: assistantMaxWidth }]}>
                {message.notice ? (
                  <View
                    style={styles.noticeBubble}
                    accessible
                    accessibilityRole="alert"
                    accessibilityLiveRegion="polite"
                    accessibilityLabel={`Bank notice: ${message.notice.title}. ${message.notice.body}`}
                    testID="bantay-chat-incident-notice"
                  >
                    <Text
                      variant="bodyStrong"
                      color={colors.warning}
                      maxFontSizeMultiplier={TEXT_SCALE}
                    >
                      {message.notice.title}
                    </Text>
                    <Text
                      variant="body"
                      color={colors.ink}
                      maxFontSizeMultiplier={TEXT_SCALE}
                    >
                      {message.notice.body}
                    </Text>
                  </View>
                ) : null}
                <View
                  style={styles.assistantBubble}
                  testID="bantay-chat-answer"
                  accessible={false}
                >
                  <View
                    accessible
                    accessibilityRole="text"
                    accessibilityLabel={answerLabel}
                    testID="bantay-chat-answer-text"
                  >
                    <Text
                      variant="bodyStrong"
                      color={colors.ink}
                      maxFontSizeMultiplier={TEXT_SCALE}
                    >
                      {lead}
                    </Text>
                    {rest ? (
                      <Text
                        variant="body"
                        color={colors.ink}
                        maxFontSizeMultiplier={TEXT_SCALE}
                      >
                        {rest}
                      </Text>
                    ) : null}
                  </View>
                  {showMore ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        expanded ? CHAT_SHOW_LESS_LABEL : CHAT_SHOW_MORE_LABEL
                      }
                      accessibilityState={{ expanded }}
                      feedbackType="highlight"
                      onPress={() =>
                        setMessages((previous) =>
                          previous.map((item) =>
                            item.id === message.id
                              ? { ...item, detailExpanded: !item.detailExpanded }
                              : item
                          )
                        )
                      }
                      style={styles.showMoreButton}
                      testID="bantay-chat-show-more"
                    >
                      <Text
                        variant="label"
                        color={colors.primary}
                        maxFontSizeMultiplier={TEXT_SCALE}
                      >
                        {expanded ? CHAT_SHOW_LESS_LABEL : CHAT_SHOW_MORE_LABEL}
                      </Text>
                    </Pressable>
                  ) : null}
                  {showMore && expanded ? (
                    <View
                      accessible
                      accessibilityRole="text"
                      accessibilityLabel={`More details. ${detailLines.join(' ')}`}
                      style={styles.detailBlock}
                      testID="bantay-chat-detail"
                    >
                      {detailLines.map((detailLine, detailIndex) => (
                        <Text
                          key={`${detailLine}-${detailIndex}`}
                          variant="body"
                          color={colors.textSecondary}
                          maxFontSizeMultiplier={TEXT_SCALE}
                        >
                          {`• ${detailLine}`}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                  {sourceTag && !hasCards ? renderSourceTag(sourceTag, false) : null}
                  {hasCards ? (
                    <View style={styles.cardSlot}>
                      <BantayChatCards cards={message.cards ?? []} />
                      {sourceTag ? renderSourceTag(sourceTag, true) : null}
                    </View>
                  ) : null}
                  {actionItems.length ? (
                    <View style={styles.actionRow} testID="bantay-chat-actions">
                      {actionItems.map((item) => (
                        <Pressable
                          key={item.key}
                          accessibilityRole="button"
                          accessibilityLabel={item.label}
                          feedbackType="highlight"
                          onPress={item.onPress}
                          style={styles.actionButton}
                        >
                          {item.key === 'ui-retry' ? null : (
                            <MessageCircle size={16} color={colors.primary} />
                          )}
                          <Text
                            variant="label"
                            color={colors.primary}
                            maxFontSizeMultiplier={TEXT_SCALE}
                          >
                            {item.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
                {timeLabel ? (
                  <Text
                    accessibilityRole="text"
                    accessibilityLabel={timeLabel}
                    variant="caption"
                    color={colors.textMuted}
                    style={styles.timeCaption}
                    testID="bantay-chat-time"
                    maxFontSizeMultiplier={TEXT_SCALE}
                  >
                    {formatChatTime(exchangeAt)}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {confirmSheet}

      <Sheet
        visible={supportVisible}
        onClose={() => setSupportVisible(false)}
        title="Contact support"
        footer={
          <Button
            title="Done"
            maxFontSizeMultiplier={TEXT_SCALE}
            onPress={() => setSupportVisible(false)}
          />
        }
      >
        <Text variant="body" color={colors.ink} maxFontSizeMultiplier={TEXT_SCALE}>
          For help with an account or a security case, use the contact details shown in
          the app. Never send passwords, codes or card numbers to support or to this chat.
        </Text>
      </Sheet>

      <Sheet
        visible={infoVisible}
        onClose={() => setInfoVisible(false)}
        title={CHAT_ABOUT_LABEL}
        footer={
          <Button
            title="Done"
            maxFontSizeMultiplier={TEXT_SCALE}
            onPress={() => setInfoVisible(false)}
          />
        }
      >
        <Text variant="body" color={colors.ink} maxFontSizeMultiplier={TEXT_SCALE}>
          {CHAT_INFO_COPY}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="How Bantay protects you, A short guide to the checks Bantay uses."
          testID="chat-protect-entry"
          onPress={() => {
            setInfoVisible(false);
            navigation.navigate('BantayProtect');
          }}
          style={styles.infoLink}
        >
          <Text
            variant="bodyStrong"
            color={colors.ink}
            maxFontSizeMultiplier={TEXT_SCALE}
          >
            How Bantay protects you
          </Text>
          <ChevronRight size={18} color={colors.textMuted} />
        </Pressable>
      </Sheet>
    </FeatureScreen>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    gap: spacing.base,
  },
  body: {
    gap: spacing.base,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  headerAction: {
    minWidth: size.touch,
    minHeight: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  inlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.tintRed,
    borderRadius: radius.sm,
  },
  inlineCopy: {
    flexShrink: 1,
  },
  daySeparator: {
    paddingVertical: spacing.md,
  },
  welcomeCard: {
    gap: spacing.md,
  },
  welcomeSurface: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    ...elevation.card,
  },
  welcomeAvatar: {
    width: 32,
    height: 32,
  },
  welcomeQuestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  welcomeChipFull: {
    width: '100%',
  },
  welcomeInfo: {
    minHeight: size.touch,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  infoLink: {
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  userRow: {
    alignItems: 'flex-end',
  },
  userColumn: {
    gap: spacing.xs,
  },
  userBubble: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  failedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  assistantRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  assistantColumn: {
    flex: 1,
    gap: spacing.sm,
    minWidth: 0,
  },
  assistantBubble: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  noticeBubble: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: radius.md,
    backgroundColor: colors.warningLight,
  },
  avatar: {
    width: 24,
    height: 24,
  },
  sourceTagAfterCards: {
    alignSelf: 'flex-start',
  },
  cardSlot: {
    gap: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionButton: {
    minHeight: size.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  showMoreButton: {
    minHeight: size.touch,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  detailBlock: {
    gap: spacing.xs,
  },
  timeCaption: {
    alignSelf: 'flex-start',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.touch,
  },
  staticDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.textMuted,
  },
  disclaimerRow: {
    alignSelf: 'center',
    maxWidth: 320,
  },
  footerStack: {
    gap: spacing.sm,
  },
  newMessagePill: {
    minHeight: size.touch,
    alignSelf: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  composerStack: {
    gap: spacing.sm,
  },
  limitComposer: {
    flex: 1,
    minHeight: size.control,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.tintOrange,
  },
  offlineCopy: {
    flexShrink: 1,
  },
  retryButton: {
    minHeight: size.touch,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  inputSlot: {
    flex: 1,
    minWidth: 0,
  },
  inputContainer: {
    flex: 1,
    width: 'auto',
    marginBottom: 0,
  },
  // Four body lines at 1.4x scaling still wrap without pushing the Send button.
  input: {
    minHeight: size.control,
    maxHeight: 96,
    textAlignVertical: 'top',
  },
  sendButton: {
    width: size.touch,
    height: size.touch,
    minWidth: size.touch,
    minHeight: size.touch,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  sendButtonDisabled: {
    backgroundColor: colors.surfaceSubtle,
  },
});
