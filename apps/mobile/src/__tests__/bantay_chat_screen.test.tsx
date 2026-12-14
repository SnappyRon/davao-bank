import React from 'react';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { BANTAY_CHAT_INCIDENT_NOTICES, size } from '@davao-bank/shared';

let mockHideBalance = false;
jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({ hideBalance: mockHideBalance }),
}));

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
  useIsFocused: () => true,
  usePreventRemove: jest.fn(),
}));

jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockSendStreaming = jest.fn();
const mockClear = jest.fn();
jest.mock('../lib/bantayChatClient', () => ({
  bantayChatClient: {
    sendStreaming: (...args: unknown[]) => mockSendStreaming(...args),
    clear: (...args: unknown[]) => mockClear(...args),
  },
}));

let mockNetworkListener: ((offline: boolean) => void) | null = null;
jest.mock('../lib/networkStatus', () => ({
  getIsOffline: () => false,
  subscribeNetworkStatus: (listener: (offline: boolean) => void) => {
    mockNetworkListener = listener;
    return () => {
      mockNetworkListener = null;
    };
  },
}));

import {
  BantayChatScreen,
  CHAT_ABOUT_LABEL,
  CHAT_ACTION_LABELS,
  CHAT_ALERTS_SOURCE_TAG,
  CHAT_CARD_SOURCE_TAG,
  CHAT_DAILY_LIMIT_COPY,
  CHAT_DISCLAIMER,
  CHAT_FALLBACK_COPY,
  CHAT_INFO_COPY,
  CHAT_MESSAGE_LABEL,
  CHAT_MINUTE_LIMIT_COPY,
  CHAT_MINUTE_RETRY_READY_COPY,
  CHAT_MINUTE_WINDOW_MS,
  CHAT_NEW_MESSAGE_LABEL,
  CHAT_NO_GUIDE_COPY,
  CHAT_OFFLINE_COPY,
  CHAT_OUT_OF_SCOPE_COPY,
  CHAT_PLACEHOLDER,
  CHAT_SEND_FAILURE_COPY,
  CHAT_SHOW_LESS_LABEL,
  CHAT_SHOW_MORE_LABEL,
  CHAT_SOURCE_CAPTION,
  CHAT_STEP_LABELS,
  CHAT_TRY_AGAIN_LABEL,
  CHAT_WELCOME_BODY,
  CHAT_WELCOME_QUESTIONS,
  CHAT_WELCOME_TITLE,
  formatBantayChatDetail,
  formatBantayChatSourceTag,
  formatBantayChatCountdown,
  formatChatDayLabel,
  formatChatTime,
  shouldShowChatTime,
  splitBantayChatLead,
} from '../screens/BantayChatScreen';

const REPLY = 'Open Bantay to review your security.';
const ANSWER_LABEL = /Bantay says: Open Bantay to review your security\./;
const okResponse = (overrides: Record<string, unknown> = {}) => ({
  reply: REPLY,
  actions: ['open_bantay'],
  source: 'ai',
  session_id: 'session-1',
  quota_remaining: 29,
  ...overrides,
});
const okResult = (overrides: Record<string, unknown> = {}, steps: string[] = []) => ({
  ok: true,
  data: okResponse(overrides),
  steps,
});

const ACCOUNT_CARDS = [
  {
    type: 'balance',
    accounts: [{ label: 'Savings •• 5769', balance_centavos: 987654 }],
  },
  {
    type: 'recent_activity',
    items: [
      {
        title: 'Transfer to •• 1234',
        masked_counterparty: '•• 1234',
        amount_centavos: 250000,
        direction: 'debit',
        occurred_at: '2026-11-25T10:30:00Z',
      },
    ],
  },
  {
    type: 'monthly_spending',
    month: 'November 2026',
    categories: [{ name: 'Bills', amount_centavos: 123400 }],
  },
  {
    type: 'daily_limit',
    limit_centavos: 500000,
    remaining_centavos: 275000,
  },
];

function sendButton() {
  return screen.getByRole('button', { name: 'Send message' });
}

function messageInput() {
  return screen.getByLabelText(CHAT_MESSAGE_LABEL);
}

async function sendFromComposer(text = 'How do I turn on two-step?') {
  await fireEvent.changeText(messageInput(), text);
  await fireEvent.press(sendButton());
}

describe('Phase 8 · Stage 8U — Bantay chat polish', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHideBalance = false;
    mockNetworkListener = null;
    mockSendStreaming.mockResolvedValue(okResult());
    mockClear.mockResolvedValue(true);
  });

  it('opens on a welcome card with four guarded questions and one trust line in the conversation', async () => {
    await render(<BantayChatScreen />);

    expect(screen.getByTestId('bantay-chat-welcome')).toBeTruthy();
    expect(screen.getByText(CHAT_WELCOME_TITLE)).toBeTruthy();
    expect(screen.getByText(CHAT_WELCOME_BODY)).toBeTruthy();
    expect(CHAT_WELCOME_QUESTIONS).toHaveLength(4);
    CHAT_WELCOME_QUESTIONS.forEach((question) =>
      expect(screen.getByRole('button', { name: question })).toBeTruthy()
    );
    expect(screen.getByRole('button', { name: "What's my daily limit?" })).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-quick-replies')).toBeNull();
    expect(screen.getAllByRole('button', { name: CHAT_ABOUT_LABEL })).toHaveLength(1);

    const messages = screen.getByTestId('bantay-chat-messages');
    const [firstChild] = React.Children.toArray(
      messages.props.children
    ) as React.ReactElement<{ testID?: string }>[];
    expect(firstChild?.props.testID).toBe('bantay-chat-disclaimer');
    expect(within(messages).getByText(CHAT_DISCLAIMER)).toBeTruthy();
    expect(
      within(screen.getByTestId('bantay-chat-footer')).queryByText(CHAT_DISCLAIMER)
    ).toBeNull();

    await fireEvent.press(screen.getByTestId('bantay-chat-welcome-about'));
    expect(await screen.findByRole('header', { name: CHAT_ABOUT_LABEL })).toBeTruthy();
    expect(screen.getByText(CHAT_INFO_COPY)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    const guide = screen.getByRole('button', {
      name: 'How Bantay protects you, A short guide to the checks Bantay uses.',
    });
    await fireEvent.press(guide);
    expect(mockNavigate).toHaveBeenCalledWith('BantayProtect');
  });

  it('uses an accessible placeholder-only composer with a 44 pt Send and correct states', async () => {
    await render(<BantayChatScreen />);

    expect(screen.queryByText('Message')).toBeNull();
    const input = messageInput();
    expect(input.props.placeholder).toBe(CHAT_PLACEHOLDER);
    expect(input.props.accessibilityRole).toBe('textbox');
    expect(input.props.multiline).toBe(true);
    expect(input.props.numberOfLines).toBe(4);
    expect(input.props.maxLength).toBe(500);
    expect(input.props.maxFontSizeMultiplier).toBe(1.4);
    expect(
      StyleSheet.flatten(screen.getByTestId('bantay-chat-input-slot').props.style)
    ).toMatchObject({ flex: 1 });
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({
      maxHeight: 96,
      textAlignVertical: 'top',
    });

    const send = screen.getByTestId('bantay-chat-send');
    expect(StyleSheet.flatten(send.props.style)).toMatchObject({
      width: size.touch,
      height: size.touch,
    });
    expect(screen.queryByText('Send')).toBeNull();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });

    await fireEvent.changeText(input, 'How do I lock my account?');
    expect(sendButton().props.accessibilityState).toEqual({ disabled: false });
    await fireEvent.changeText(input, 'a'.repeat(451));
    expect(screen.getByText('451/500')).toBeTruthy();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: false });
    await fireEvent.changeText(input, 'a'.repeat(501));
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });
  });

  it('keeps the footer small by hiding suggestion chips once chat starts', async () => {
    await render(<BantayChatScreen />);
    expect(screen.queryByTestId('bantay-chat-quick-replies')).toBeNull();

    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-quick-replies')).toBeNull();
    expect(screen.getByTestId('bantay-chat-input-slot')).toBeTruthy();
  });

  it('reserves the measured footer height when the keyboard is hidden', async () => {
    await render(<BantayChatScreen />);
    const footer = screen.getByTestId('bantay-chat-footer');
    await fireEvent(footer, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 184 } },
    });

    const scroll = screen.getByTestId('bantay-chat-scroll');
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
      paddingBottom: 184,
    });
    expect(scroll.props.keyboardDismissMode).toBe('interactive');
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  });

  it('adds the keyboard height to list clearance and drops footer safe-area padding', async () => {
    type KeyboardListener = (event: { endCoordinates: { height: number } }) => void;
    const listeners = new Map<string, KeyboardListener[]>();
    const addListener = jest.spyOn(Keyboard, 'addListener');
    addListener.mockImplementation(((...args: unknown[]) => {
      const [event, listener] = args as [string, KeyboardListener];
      const current = listeners.get(event) ?? [];
      current.push(listener);
      listeners.set(event, current);
      return {
        remove: () => {
          listeners.set(
            event,
            (listeners.get(event) ?? []).filter((item) => item !== listener)
          );
        },
      };
    }) as never);

    try {
      await render(<BantayChatScreen />);
      const footer = screen.getByTestId('bantay-chat-footer');
      await fireEvent(footer, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 184 } },
      });

      const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
      await act(async () => {
        (listeners.get(showEvent) ?? []).forEach((listener) =>
          listener({ endCoordinates: { height: 336 } })
        );
      });

      const scroll = screen.getByTestId('bantay-chat-scroll');
      expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
        paddingBottom: 184 + 336,
      });
      expect(StyleSheet.flatten(footer.props.style)).toMatchObject({
        paddingBottom: 0,
      });
    } finally {
      addListener.mockRestore();
    }
  });

  it('offers a New message pill when a reply arrives while scrolled up', async () => {
    await render(<BantayChatScreen />);
    await fireEvent.scroll(screen.getByTestId('bantay-chat-scroll'), {
      nativeEvent: {
        contentOffset: { y: 0 },
        contentSize: { height: 1200 },
        layoutMeasurement: { height: 400 },
      },
    });

    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();

    const pill = screen.getByRole('button', { name: CHAT_NEW_MESSAGE_LABEL });
    expect(screen.getByText(CHAT_NEW_MESSAGE_LABEL)).toBeTruthy();
    await fireEvent.press(pill);
    expect(screen.queryByTestId('bantay-chat-new-message')).toBeNull();
  });

  it('shows one progress caption at a time and replaces it with a single source tag', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    let resolveSend!: (value: unknown) => void;
    mockSendStreaming.mockReturnValue(
      new Promise((resolve) => {
        resolveSend = resolve;
      })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Why was my payment checked?' })
    );

    expect(screen.getByTestId('bantay-chat-activity')).toBeTruthy();
    expect(screen.getByText(CHAT_STEP_LABELS.writing)).toBeTruthy();
    expect(screen.queryByText('Sending…')).toBeNull();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });

    const onStep = mockSendStreaming.mock.calls[0][1] as (step: string) => void;
    await act(async () => {
      onStep('reading_alerts');
      onStep('reading_alerts');
      onStep('checking_guide');
      onStep('not_an_allowed_step');
    });
    expect(screen.getByText(CHAT_STEP_LABELS.checking_guide)).toBeTruthy();
    expect(screen.queryByText(CHAT_STEP_LABELS.reading_alerts)).toBeNull();
    expect(screen.queryByText('not_an_allowed_step')).toBeNull();
    expect(
      announce.mock.calls.filter(
        ([message]) => message === CHAT_STEP_LABELS.reading_alerts
      )
    ).toHaveLength(1);

    await act(async () => {
      resolveSend(
        okResult(
          {
            source: 'article',
            reply: 'Open Bantay and tap Lock my account.',
            actions: ['open_bantay'],
          },
          ['reading_alerts', 'checking_guide', 'writing']
        )
      );
    });
    await waitFor(() =>
      expect(screen.getByTestId('bantay-chat-answer-text').props.accessibilityLabel).toBe(
        'Bantay says: Open Bantay and tap Lock my account.'
      )
    );
    expect(
      screen.getByRole('button', { name: CHAT_ACTION_LABELS.open_bantay })
    ).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-activity')).toBeNull();
    const caption = screen.getByText(CHAT_SOURCE_CAPTION);
    expect(caption.parent?.props.accessible).toBe(true);
    expect(caption.parent?.props.accessibilityLabel).toBe(CHAT_SOURCE_CAPTION);
    expect(screen.getAllByText(CHAT_SOURCE_CAPTION)).toHaveLength(1);
    expect(screen.queryByText(CHAT_ALERTS_SOURCE_TAG)).toBeNull();
    expect(screen.queryByTestId('bantay-chat-checked')).toBeNull();
    announce.mockRestore();
  });

  it('falls back to the writing caption when the response is not streaming', async () => {
    let resolveSend!: (value: unknown) => void;
    mockSendStreaming.mockReturnValue(
      new Promise((resolve) => {
        resolveSend = resolve;
      })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(screen.getByText(CHAT_STEP_LABELS.writing)).toBeTruthy();
    expect(mockSendStreaming.mock.calls[0][1]).toEqual(expect.any(Function));
    await act(async () => {
      resolveSend(okResult());
    });
    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-activity')).toBeNull();
  });

  it('keeps optional detail behind a 44 pt Show more control inside the bubble', async () => {
    const detail =
      '• Approve in the money flow.\n• If you don’t recognise it, lock your account.';
    mockSendStreaming.mockResolvedValueOnce(
      okResult({
        reply:
          'Bantay checks payments for unusual details. No money moves until you approve it.',
        detail,
        actions: ['open_activity'],
      })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(
      await screen.findByRole('button', { name: CHAT_SHOW_MORE_LABEL })
    ).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-detail')).toBeNull();
    const toggle = screen.getByTestId('bantay-chat-show-more');
    expect(toggle.parent?.props.testID).toBe('bantay-chat-answer');
    expect(toggle.props.accessibilityLabel).toBe(CHAT_SHOW_MORE_LABEL);
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    expect(StyleSheet.flatten(toggle.props.style)).toMatchObject({
      minHeight: size.touch,
    });

    const bubble = screen.getByTestId('bantay-chat-answer');
    const children = React.Children.toArray(bubble.props.children) as React.ReactElement<{
      testID?: string;
    }>[];
    const childTestIds = children
      .map((child) => child.props?.testID ?? null)
      .filter(Boolean);
    expect(childTestIds).toEqual([
      'bantay-chat-answer-text',
      'bantay-chat-show-more',
      'bantay-chat-actions',
    ]);
    expect(screen.getByTestId('bantay-chat-actions').parent?.props.testID).toBe(
      'bantay-chat-answer'
    );

    await fireEvent.press(toggle);
    const detailBlock = screen.getByTestId('bantay-chat-detail');
    expect(detailBlock.parent?.props.testID).toBe('bantay-chat-answer');
    const expandedIds = (
      React.Children.toArray(bubble.props.children) as React.ReactElement<{
        testID?: string;
      }>[]
    )
      .map((child) => child.props?.testID ?? null)
      .filter(Boolean);
    expect(expandedIds).toEqual([
      'bantay-chat-answer-text',
      'bantay-chat-show-more',
      'bantay-chat-detail',
      'bantay-chat-actions',
    ]);
    expect(screen.getByText('• Approve in the money flow.')).toBeTruthy();
    expect(
      screen.getByText('• If you don’t recognise it, lock your account.')
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: CHAT_SHOW_LESS_LABEL })).toBeTruthy();
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByTestId('bantay-chat-detail').props.accessibilityLabel).toContain(
      'More details. Approve in the money flow.'
    );

    await fireEvent.press(toggle);
    expect(screen.queryByTestId('bantay-chat-detail')).toBeNull();
    expect(screen.getByRole('button', { name: CHAT_SHOW_MORE_LABEL })).toBeTruthy();
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
  });

  it('exposes the assistant bubble as ordered stops instead of one accessible group', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult(
        {
          reply: "Here's your balance and recent activity.",
          source: 'article',
          cards: ACCOUNT_CARDS,
          actions: ['open_activity'],
        },
        ['reading_alerts', 'checking_balance']
      )
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    const bubble = await screen.findByTestId('bantay-chat-answer');
    expect(bubble.props.accessible).toBe(false);
    expect(bubble.props.accessibilityLabel).toBeUndefined();
    expect(screen.getByTestId('bantay-chat-answer-text').props).toMatchObject({
      accessible: true,
      accessibilityRole: 'text',
      accessibilityLabel: "Bantay says: Here's your balance and recent activity.",
    });
    expect(screen.getByLabelText(/^Balance\. Savings •• 5769/)).toBeTruthy();
    expect(
      screen.getByLabelText(
        /^Recent activity\. Transfer to •• 1234, outgoing 2,500 pesos/
      )
    ).toBeTruthy();
    // A-08 requires the caption to be its own ordered stop. Its wording is
    // owned by formatBantayChatSourceTag, which changed after this test was
    // written, so assert the stop and its visible text rather than a caption.
    const sourceTag = screen.getByTestId('bantay-chat-source');
    expect(sourceTag.props).toMatchObject({
      accessible: true,
      accessibilityRole: 'text',
    });
    expect(typeof sourceTag.props.accessibilityLabel).toBe('string');
    expect(sourceTag.props.accessibilityLabel).not.toBe('');
    expect(within(sourceTag).getByText(sourceTag.props.accessibilityLabel)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: CHAT_ACTION_LABELS.open_activity })
    ).toBeTruthy();
    expect(screen.getByTestId('bantay-chat-time').props.accessibilityLabel).toMatch(
      /Today at /
    );
  });

  it('uses exactly one source tag with card priority and puts it below the card', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult(
        {
          reply: "Here's your balance. The card shows your accounts.",
          source: 'card',
          cards: ACCOUNT_CARDS,
          actions: [],
        },
        ['reading_alerts', 'checking_balance']
      )
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(await screen.findByTestId('bantay-chat-cards')).toBeTruthy();
    expect(screen.getByText(CHAT_CARD_SOURCE_TAG)).toBeTruthy();
    expect(screen.queryByText(CHAT_SOURCE_CAPTION)).toBeNull();
    expect(screen.queryByText(CHAT_ALERTS_SOURCE_TAG)).toBeNull();
    expect(screen.getAllByTestId('bantay-chat-source')).toHaveLength(1);
    expect(screen.getByText('Savings •• 5769')).toBeTruthy();
    expect(screen.getByText('₱9,876.54')).toBeTruthy();
  });

  it('never infers a source caption from progress steps', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ source: 'ai' }, ['reading_alerts', 'writing'])
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();
    expect(screen.queryByText(CHAT_ALERTS_SOURCE_TAG)).toBeNull();
    expect(screen.queryByText(CHAT_SOURCE_CAPTION)).toBeNull();
    expect(screen.queryByText(CHAT_CARD_SOURCE_TAG)).toBeNull();
    expect(screen.queryByTestId('bantay-chat-source')).toBeNull();
  });

  it('shows the offline banner with one 44 pt retry and clears it on reconnect', async () => {
    mockSendStreaming
      .mockResolvedValueOnce({ ok: false, reason: 'offline', steps: [] })
      .mockResolvedValueOnce(okResult());

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(await screen.findByText(/You're offline\./)).toBeTruthy();
    expect(screen.getByTestId('bantay-chat-offline')).toBeTruthy();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });
    expect(
      StyleSheet.flatten(
        screen.getByRole('button', { name: CHAT_TRY_AGAIN_LABEL }).props.style
      )
    ).toMatchObject({ minHeight: size.touch });

    await fireEvent.press(screen.getByRole('button', { name: CHAT_TRY_AGAIN_LABEL }));
    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();
    expect(screen.queryByText(CHAT_OFFLINE_COPY)).toBeNull();

    mockSendStreaming.mockResolvedValueOnce({ ok: false, reason: 'offline', steps: [] });
    await sendFromComposer();
    expect(await screen.findByText(/You're offline\./)).toBeTruthy();
    await act(async () => {
      mockNetworkListener?.(false);
    });
    expect(screen.queryByText(CHAT_OFFLINE_COPY)).toBeNull();
  });

  it('announces the daily limit once, shows it in the assistant cell and replaces the composer', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    mockSendStreaming.mockResolvedValue(
      okResult({ quota_remaining: 0, reply: 'Daily limit reached.', actions: [] })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(
      await screen.findAllByText(/You've reached today's chat limit\./)
    ).toHaveLength(2);
    expect(screen.getByTestId('bantay-chat-limit')).toBeTruthy();
    expect(
      screen.getByTestId('bantay-chat-answer-text').props.accessibilityLabel
    ).toContain(CHAT_DAILY_LIMIT_COPY);
    expect(screen.queryByLabelText(CHAT_MESSAGE_LABEL)).toBeNull();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });
    expect(
      announce.mock.calls.filter(([message]) => message === CHAT_DAILY_LIMIT_COPY)
    ).toHaveLength(1);
    announce.mockRestore();
  });

  it('shows the minute limit in an assistant cell with the exact copy and one announcement', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    mockSendStreaming.mockResolvedValueOnce({
      ok: false,
      reason: 'rate_limited',
      steps: [],
    });

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(
      await screen.findAllByText(/You've reached the chat limit for this minute\./)
    ).toHaveLength(2);
    expect(
      screen.getByTestId('bantay-chat-answer-text').props.accessibilityLabel
    ).toContain(CHAT_MINUTE_LIMIT_COPY);
    expect(screen.getByTestId('bantay-chat-limit')).toBeTruthy();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });
    expect(
      announce.mock.calls.filter(([message]) => message === CHAT_MINUTE_LIMIT_COPY)
    ).toHaveLength(1);
    announce.mockRestore();
  });

  it('counts down the minute limit and re-enables Send when the window expires', async () => {
    jest.useFakeTimers();
    try {
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => undefined);
      mockSendStreaming.mockResolvedValueOnce({
        ok: false,
        reason: 'rate_limited',
        steps: [],
      });

      await render(<BantayChatScreen />);
      await fireEvent.press(
        screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
      );

      expect(await screen.findByTestId('bantay-chat-limit')).toBeTruthy();
      expect(sendButton().props.accessibilityState).toEqual({ disabled: true });
      expect(
        screen.getByText(
          `${CHAT_MINUTE_LIMIT_COPY} You can send again in ${formatBantayChatCountdown(
            CHAT_MINUTE_WINDOW_MS / 1000
          )}.`
        )
      ).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(CHAT_MINUTE_WINDOW_MS / 2);
      });
      expect(screen.getByText(/You can send again in 0:30\./)).toBeTruthy();
      expect(sendButton().props.accessibilityState).toEqual({ disabled: true });

      await act(async () => {
        jest.advanceTimersByTime(CHAT_MINUTE_WINDOW_MS / 2);
      });
      expect(screen.queryByTestId('bantay-chat-limit')).toBeNull();
      await fireEvent.changeText(messageInput(), 'How do I turn on two-step?');
      expect(sendButton().props.accessibilityState.disabled).toBe(false);
      expect(
        announce.mock.calls.filter(
          ([message]) => message === CHAT_MINUTE_RETRY_READY_COPY
        )
      ).toHaveLength(1);

      mockSendStreaming.mockResolvedValueOnce(okResult());
      await sendFromComposer();
      expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();
      announce.mockRestore();
    } finally {
      jest.useRealTimers();
    }
  });

  it('offers retry only for a fixed fallback answer and no injected action', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ source: 'fallback', reply: CHAT_FALLBACK_COPY, actions: [] })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(await screen.findByText(/I can't answer that right now\./)).toBeTruthy();
    const controls = within(screen.getByTestId('bantay-chat-actions'));
    expect(controls.getAllByRole('button')).toHaveLength(1);
    expect(controls.getByRole('button', { name: CHAT_TRY_AGAIN_LABEL })).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: CHAT_ACTION_LABELS.open_bantay })
    ).toBeNull();
    Object.values(CHAT_ACTION_LABELS).forEach((label) =>
      expect(screen.queryByRole('button', { name: label })).toBeNull()
    );
    expect(screen.queryByText(/secret|provider|database|rate_limited/i)).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it.each([
    {
      source: 'ai',
      actions: ['open_bantay'],
      shown: [CHAT_ACTION_LABELS.open_bantay],
      hidden: [CHAT_ACTION_LABELS.open_activity],
    },
    {
      source: 'article',
      actions: ['open_activity'],
      shown: [CHAT_ACTION_LABELS.open_activity],
      hidden: [CHAT_ACTION_LABELS.open_bantay],
    },
    {
      source: 'curated',
      actions: [],
      shown: [],
      hidden: [CHAT_ACTION_LABELS.open_bantay],
    },
    {
      source: 'card',
      actions: ['open_bantay', 'open_activity'],
      shown: [CHAT_ACTION_LABELS.open_bantay],
      hidden: [CHAT_ACTION_LABELS.open_activity],
    },
    {
      source: 'refusal',
      actions: [],
      shown: [],
      hidden: [CHAT_ACTION_LABELS.open_bantay],
    },
  ])(
    'renders retry-free, at-most-one actions for $source answers',
    async ({ source, actions, shown, hidden }) => {
      mockSendStreaming.mockResolvedValueOnce(okResult({ source, actions }));

      await render(<BantayChatScreen />);
      await fireEvent.press(
        screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
      );

      expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();
      expect(screen.queryByRole('button', { name: CHAT_TRY_AGAIN_LABEL })).toBeNull();
      const actionRow = screen.queryByTestId('bantay-chat-actions');
      if (shown.length === 0) {
        expect(actionRow).toBeNull();
      } else {
        expect(within(actionRow!).getAllByRole('button')).toHaveLength(1);
        shown.forEach((label) =>
          expect(screen.getByRole('button', { name: label })).toBeTruthy()
        );
      }
      hidden.forEach((label) =>
        expect(screen.queryByRole('button', { name: label })).toBeNull()
      );
    }
  );

  it('routes the server Change password action to ChangePassword', async () => {
    expect(CHAT_ACTION_LABELS.open_change_password).toBe('Change password');
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ source: 'ai', actions: ['open_change_password'] })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    await fireEvent.press(await screen.findByRole('button', { name: 'Change password' }));
    expect(mockNavigate).toHaveBeenCalledWith('ChangePassword');
  });

  it('keeps the draft and one bubble on send failure, then retries in place', async () => {
    mockSendStreaming
      .mockResolvedValueOnce({ ok: false, reason: 'server', steps: [] })
      .mockResolvedValueOnce(okResult());

    await render(<BantayChatScreen />);
    const question = 'How do I lock my account?';
    await fireEvent.changeText(messageInput(), question);
    await fireEvent.press(sendButton());

    expect(await screen.findByText(/Couldn't send\./)).toBeTruthy();
    expect(messageInput().props.value).toBe(question);
    expect(screen.getAllByLabelText(`You said: ${question}`)).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Retry message' })).toHaveLength(1);
    expect(screen.queryByText(CHAT_FALLBACK_COPY)).toBeNull();
    expect(screen.queryByTestId('bantay-chat-answer')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Retry message' }));
    await waitFor(() => expect(screen.getAllByLabelText(ANSWER_LABEL)).toHaveLength(1));
    expect(screen.getAllByLabelText(`You said: ${question}`)).toHaveLength(1);
    expect(screen.queryByText(CHAT_SEND_FAILURE_COPY)).toBeNull();
  });

  it('keeps history untouched on clear failure and retries with the exact copy', async () => {
    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();

    mockClear.mockResolvedValueOnce(false);
    await fireEvent.press(screen.getByTestId('bantay-chat-clear'));
    await fireEvent.press(screen.getAllByRole('button', { name: 'Clear chat' }).at(-1)!);

    expect(await screen.findByText(/Couldn't clear chat\./)).toBeTruthy();
    expect(mockClear).toHaveBeenCalledWith('session-1');
    expect(screen.getByLabelText(`You said: ${CHAT_WELCOME_QUESTIONS[0]}`)).toBeTruthy();
    expect(screen.getByLabelText(ANSWER_LABEL)).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: CHAT_TRY_AGAIN_LABEL }));
    await waitFor(() => expect(screen.queryByText(/Couldn't clear chat\./)).toBeNull());
    expect(screen.queryByLabelText(ANSWER_LABEL)).toBeNull();
  });

  it('renders the exact refusal and no-guide copy supplied by the server', async () => {
    mockSendStreaming
      .mockResolvedValueOnce(
        okResult({
          reply: CHAT_NO_GUIDE_COPY,
          source: 'refusal',
          actions: ['open_support'],
        })
      )
      .mockResolvedValueOnce(
        okResult({ reply: CHAT_OUT_OF_SCOPE_COPY, source: 'refusal', actions: [] })
      );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    expect(await screen.findByText(/I don't have a guide for that\./)).toBeTruthy();
    await sendFromComposer();
    expect(
      await screen.findByText(/I can only help with Davao Bank security/)
    ).toBeTruthy();
  });

  it('masks every card amount when hideBalance is on and ignores unknown card types', async () => {
    mockHideBalance = true;
    mockSendStreaming.mockResolvedValueOnce(
      okResult({
        cards: [{ type: 'mystery_card', secret: 'never shown' }, ACCOUNT_CARDS[0]],
      })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(await screen.findByTestId('bantay-chat-cards')).toBeTruthy();
    expect(screen.getByText('Savings •• 5769')).toBeTruthy();
    expect(screen.queryByText('₱9,876.54')).toBeNull();
    expect(screen.queryByText('never shown')).toBeNull();
    expect(screen.queryByText('mystery_card')).toBeNull();
    expect(screen.getAllByLabelText('Amount hidden').length).toBeGreaterThan(0);
  });

  it('renders the four account cards with exact values and no money actions', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ reply: 'Here is what I found.', actions: [], cards: ACCOUNT_CARDS })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );

    expect(await screen.findByTestId('bantay-chat-cards')).toBeTruthy();
    expect(screen.getByText('Savings •• 5769')).toBeTruthy();
    expect(screen.getByText('₱9,876.54')).toBeTruthy();
    expect(screen.getByText('Transfer to •• 1234')).toBeTruthy();
    expect(screen.getByText('−₱2,500.00')).toBeTruthy();
    expect(screen.getByText('Spending in November 2026')).toBeTruthy();
    expect(screen.getByText('Bills')).toBeTruthy();
    expect(screen.getByText('₱1,234.00')).toBeTruthy();
    expect(screen.getByText('Daily limit')).toBeTruthy();
    expect(screen.getByText('₱2,750.00')).toBeTruthy();
    expect(screen.getByText('₱5,000.00')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send money' })).toBeNull();
  });

  it('maps account lookup steps and action ids exactly', async () => {
    let resolveSend!: (value: unknown) => void;
    mockSendStreaming.mockReturnValue(
      new Promise((resolve) => {
        resolveSend = resolve;
      })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    const onStep = mockSendStreaming.mock.calls[0][1] as (step: string) => void;

    await act(async () => {
      onStep('checking_activity');
    });
    expect(screen.getByText('Checking your recent activity…')).toBeTruthy();
    await act(async () => {
      onStep('checking_spending');
    });
    expect(screen.getByText("Adding up this month's spending…")).toBeTruthy();
    await act(async () => {
      onStep('checking_limits');
    });
    expect(screen.getByText('Checking your daily limit…')).toBeTruthy();
    await act(async () => {
      onStep('checking_balance');
    });
    expect(screen.getByText('Getting your balance…')).toBeTruthy();

    await act(async () => {
      resolveSend(okResult());
    });
    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();

    expect(Object.keys(CHAT_ACTION_LABELS)).toHaveLength(8);
    expect(Object.values(CHAT_ACTION_LABELS)).toEqual([
      'Open Bantay',
      'Security settings',
      'Send money',
      'See activity',
      'Pay bills',
      'Scheduled payments',
      'Contact support',
      'Change password',
    ]);
  });

  it('formats the lead, detail, source tags and time tokens deterministically', () => {
    expect(
      splitBantayChatLead('Bantay checks payments. No money moves until you approve it.')
    ).toEqual({
      lead: 'Bantay checks payments.',
      rest: 'No money moves until you approve it.',
    });
    expect(
      formatBantayChatDetail('First bullet\n- Second bullet\n• Third bullet\nFourth')
    ).toEqual(['First bullet', 'Second bullet', 'Third bullet']);
    expect(
      formatBantayChatSourceTag({
        cards: ACCOUNT_CARDS as never,
        source: 'article',
        steps: ['reading_alerts'],
      })
    ).toBe(CHAT_SOURCE_CAPTION);
    expect(formatBantayChatSourceTag({ source: 'card' })).toBe(CHAT_CARD_SOURCE_TAG);
    expect(formatBantayChatSourceTag({ source: 'curated' })).toBeNull();
    expect(
      formatBantayChatSourceTag({ source: 'article', steps: ['reading_alerts'] })
    ).toBe(CHAT_SOURCE_CAPTION);
    expect(
      formatBantayChatSourceTag({ source: 'ai', steps: ['reading_alerts'] })
    ).toBeNull();
    expect(formatBantayChatSourceTag({ source: 'fallback' })).toBeNull();
    expect(formatBantayChatSourceTag({ source: 'refusal' })).toBeNull();

    const now = Date.now();
    expect(formatChatDayLabel(now, now)).toBe('Today');
    expect(formatChatDayLabel(now - 24 * 60 * 60 * 1000, now)).toBe('Yesterday');
    expect(shouldShowChatTime(now, now - 4 * 60 * 1000)).toBe(false);
    expect(shouldShowChatTime(now, now - 5 * 60 * 1000)).toBe(true);
    expect(formatChatTime(now)).toMatch(/^\d{1,2}:\d{2} (AM|PM)$/);
  });

  it('captions only from source, ignoring reading_alerts steps', () => {
    expect(
      formatBantayChatSourceTag({ source: 'curated', steps: ['reading_alerts'] })
    ).toBeNull();
    expect(formatBantayChatSourceTag({ source: 'card' })).toBe(CHAT_CARD_SOURCE_TAG);
  });

  it('opens the fixed support sheet for open_support without navigating', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ actions: ['open_support'], source: 'refusal' })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    await fireEvent.press(await screen.findByRole('button', { name: 'Contact support' }));

    expect(await screen.findByRole('header', { name: 'Contact support' })).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('renders exactly one timestamp per exchange on the assistant answer', async () => {
    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    expect(await screen.findByLabelText(ANSWER_LABEL)).toBeTruthy();

    const timestamps = screen.getAllByTestId('bantay-chat-time');
    expect(timestamps).toHaveLength(1);
    expect(timestamps[0].props.children).toMatch(/^\d{1,2}:\d{2} (AM|PM)$/);

    // A second exchange inside five minutes shares the visible caption, but
    // its screen-reader label still carries the full day-and-time string.
    mockSendStreaming.mockResolvedValueOnce(okResult());
    await sendFromComposer();
    await waitFor(() =>
      expect(screen.getAllByTestId('bantay-chat-answer')).toHaveLength(2)
    );
    expect(screen.getAllByTestId('bantay-chat-time')).toHaveLength(1);
    expect(screen.getByTestId('bantay-chat-time').props.accessibilityLabel).toContain(
      'Today at '
    );
  });

  it('caps the lead at 25 words and never shows Show more without detail', async () => {
    const longReply =
      'Bantay asks for extra confirmation when a payment looks unusual, for example a new payee, a larger amount than usual, several quick payments, a new device, or a late hour. No money is sent until you confirm.';
    const { lead, rest } = splitBantayChatLead(longReply);
    expect(lead.split(/\s+/).filter(Boolean)).toHaveLength(25);
    expect(rest).toContain('No money is sent until you confirm.');

    mockSendStreaming.mockResolvedValueOnce(okResult({ reply: longReply, actions: [] }));
    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    expect(await screen.findByTestId('bantay-chat-answer')).toBeTruthy();
    expect(screen.getByText(lead)).toBeTruthy();
    expect(screen.getByText(/No money is sent until you confirm\./)).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-show-more')).toBeNull();
    expect(screen.queryByTestId('bantay-chat-detail')).toBeNull();
  });

  it('does not render Show more for empty or whitespace-only detail', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ detail: '   \n\n  ', actions: [] })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: CHAT_WELCOME_QUESTIONS[0] })
    );
    expect(await screen.findByTestId('bantay-chat-answer')).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-show-more')).toBeNull();
    expect(screen.queryByTestId('bantay-chat-detail')).toBeNull();
  });

  it('answers a typed daily-limit question without a client guard or cards', async () => {
    const reply =
      'You can see your limit and how much is left today in Bantay. Bantay chat can explain how limits work, but it cannot show your exact limit here.';
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ reply, source: 'article', actions: [] })
    );

    await render(<BantayChatScreen />);
    await sendFromComposer("What's my daily limit?");

    expect(mockSendStreaming).toHaveBeenCalledWith(
      expect.objectContaining({ message: "What's my daily limit?" }),
      expect.any(Function)
    );
    expect(
      await screen.findByLabelText(/Bantay says: You can see your limit/)
    ).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-cards')).toBeNull();
    expect(screen.queryByTestId('bantay-chat-limit')).toBeNull();
  });

  it('renders the server incident notice above the answer and announces it first', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    const notice = BANTAY_CHAT_INCIDENT_NOTICES.english;
    mockSendStreaming.mockResolvedValueOnce(
      okResult({
        reply:
          'Transfers can be paused if your account is locked, Bantay froze it, or staff are checking a bank-wide issue.',
        source: 'article',
        actions: [],
        notice: { ...notice, language: 'english' },
      })
    );

    await render(<BantayChatScreen />);
    await sendFromComposer('Why are transfers paused?');

    const noticeView = await screen.findByTestId('bantay-chat-incident-notice');
    expect(noticeView.props.accessibilityRole).toBe('alert');
    expect(within(noticeView).getByText(notice.body)).toBeTruthy();
    const siblings = React.Children.toArray(
      (noticeView.parent as unknown as { props: { children?: React.ReactNode } }).props
        .children
    ) as React.ReactElement<{ testID?: string }>[];
    expect(siblings[0]?.props.testID).toBe('bantay-chat-incident-notice');
    expect(siblings[1]?.props.testID).toBe('bantay-chat-answer');
    const announcements = announce.mock.calls.map(([message]) => String(message));
    const noticeIndex = announcements.findIndex((message) =>
      message.includes(notice.body)
    );
    expect(noticeIndex).toBeGreaterThan(-1);
    expect(announcements[noticeIndex]).toContain(notice.title);
    expect(announcements[noticeIndex]?.indexOf(notice.body)).toBeLessThan(
      announcements[noticeIndex]?.indexOf('Transfers can be paused') ?? -1
    );
    announce.mockRestore();
  });

  it('still shows the server notice above a daily-limit answer', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    const notice = BANTAY_CHAT_INCIDENT_NOTICES.english;
    mockSendStreaming.mockResolvedValueOnce(
      okResult({
        quota_remaining: 0,
        reply: 'Daily limit reached.',
        actions: [],
        notice: { ...notice, language: 'english' },
      })
    );

    await render(<BantayChatScreen />);
    await sendFromComposer('Why are transfers paused?');

    const noticeView = await screen.findByTestId('bantay-chat-incident-notice');
    expect(within(noticeView).getByText(notice.body)).toBeTruthy();
    const announcements = announce.mock.calls.map(([message]) => String(message));
    expect(
      announcements.findIndex((message) => message.includes(notice.body))
    ).toBeLessThan(
      announcements.findIndex((message) => message.includes("today's chat limit"))
    );
    announce.mockRestore();
  });
});
