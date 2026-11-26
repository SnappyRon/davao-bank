import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { size, spacing } from '@davao-bank/shared';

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
  CHAT_ACTION_LABELS,
  CHAT_CLEAR_FAILURE_COPY,
  CHAT_DAILY_LIMIT_COPY,
  CHAT_DISCLAIMER,
  CHAT_FALLBACK_COPY,
  CHAT_MINUTE_LIMIT_COPY,
  CHAT_OFFLINE_COPY,
  CHAT_QUICK_REPLIES,
  CHAT_HIDE_CHECKED_LABEL,
  CHAT_SOURCE_CAPTION,
  CHAT_STEP_LABELS,
  formatCheckedNote,
} from '../screens/BantayChatScreen';

const REPLY = 'Open Bantay to review your security.';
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

function sendButton() {
  return screen.getByRole('button', { name: 'Send message' });
}

describe('Phase 8 · Stage 8O — Bantay AI chat screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockNetworkListener = null;
    mockSendStreaming.mockResolvedValue(okResult());
    mockClear.mockResolvedValue(true);
  });

  it('pins the safety line once and lays out a full-width 4-line input with a 44 pt icon Send', async () => {
    await render(<BantayChatScreen />);

    expect(screen.getAllByText(CHAT_DISCLAIMER)).toHaveLength(1);
    expect(screen.queryByLabelText(`Bantay says: ${CHAT_DISCLAIMER}`)).toBeNull();
    CHAT_QUICK_REPLIES.forEach((reply) =>
      expect(screen.getByRole('button', { name: reply })).toBeTruthy()
    );

    expect(
      StyleSheet.flatten(screen.getByTestId('bantay-chat-input-slot').props.style)
    ).toMatchObject({ flex: 1 });
    const input = screen.getByLabelText('Message');
    expect(input.props.multiline).toBe(true);
    expect(input.props.numberOfLines).toBe(4);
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
    expect(send.props.accessibilityState).toEqual({ disabled: true });

    await fireEvent.changeText(input, 'How do I lock my account?');
    expect(sendButton().props.accessibilityState).toEqual({ disabled: false });
  });

  it('keeps the quick replies in a horizontal scroller with visible indicator and edge padding', async () => {
    await render(<BantayChatScreen />);

    const chips = screen.getByTestId('bantay-chat-quick-replies');
    expect(chips.props.horizontal).toBe(true);
    expect(chips.props.showsHorizontalScrollIndicator).toBe(true);
    expect(StyleSheet.flatten(chips.props.contentContainerStyle)).toMatchObject({
      paddingHorizontal: spacing.screenSide,
    });
  });

  it('updates one activity caption per streamed step, announces once and collapses to a hideable note', async () => {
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
    await fireEvent.press(screen.getByRole('button', { name: 'Is my account locked?' }));

    const call = mockSendStreaming.mock.calls[0];
    expect(call[0]).toEqual({
      message: 'Is my account locked?',
      session_id: undefined,
    });
    expect(screen.getByText('Sending…')).toBeTruthy();
    expect(screen.getByTestId('bantay-chat-activity')).toBeTruthy();
    expect(screen.getByText(CHAT_STEP_LABELS.writing)).toBeTruthy();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });

    const onStep = call[1] as (step: string) => void;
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
      resolveSend(okResult({}, ['reading_alerts', 'checking_guide', 'writing']));
    });
    expect(await screen.findByLabelText(`Bantay says: ${REPLY}`)).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-activity')).toBeNull();
    expect(screen.getByText('Checked: security alerts · guide')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: CHAT_HIDE_CHECKED_LABEL }));
    expect(screen.queryByTestId('bantay-chat-checked')).toBeNull();
    announce.mockRestore();
  });

  it('falls back to the writing caption when the response has no streamed steps', async () => {
    let resolveSend!: (value: unknown) => void;
    mockSendStreaming.mockReturnValue(
      new Promise((resolve) => {
        resolveSend = resolve;
      })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Safety tips' }));
    expect(screen.getByText(CHAT_STEP_LABELS.writing)).toBeTruthy();
    expect(mockSendStreaming.mock.calls[0][1]).toEqual(expect.any(Function));

    await act(async () => {
      resolveSend(okResult());
    });
    expect(await screen.findByLabelText(`Bantay says: ${REPLY}`)).toBeTruthy();
    expect(screen.queryByTestId('bantay-chat-checked')).toBeNull();
  });

  it('renders the guide caption only for articles, above actions and in one a11y label', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ source: 'article', reply: 'Open Bantay and tap Lock my account.' })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Why was my payment checked?' })
    );

    const replyText = 'Open Bantay and tap Lock my account.';
    const caption = await screen.findByText(CHAT_SOURCE_CAPTION);
    expect(caption.props.accessible).toBeUndefined();
    expect(caption.parent?.props.accessible).toBe(false);
    expect(
      screen.getByLabelText(`Bantay says: ${replyText} ${CHAT_SOURCE_CAPTION}`)
    ).toBeTruthy();

    const answer = screen.getByTestId('bantay-chat-answer');
    const actions = screen.getByTestId('bantay-chat-actions');
    const row = answer.parent;
    expect(row?.children.indexOf(answer)).toBeLessThan(
      row?.children.indexOf(actions) ?? -1
    );
    const order = answer
      .queryAll((node) => typeof node.props.children === 'string')
      .map((node) => node.props.children);
    expect(order.indexOf(replyText)).toBeLessThan(order.indexOf(CHAT_SOURCE_CAPTION));

    const action = screen.getByRole('button', { name: 'Open Bantay' });
    await fireEvent.press(action);
    expect(mockNavigate).toHaveBeenCalledWith('BantaySecurity');
  });

  it('shows the offline banner, disables Send, and clears on Try again or reconnect', async () => {
    mockSendStreaming
      .mockResolvedValueOnce({ ok: false, reason: 'offline', steps: [] })
      .mockResolvedValueOnce(okResult());

    await render(<BantayChatScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Safety tips' }));

    expect(await screen.findByText(CHAT_OFFLINE_COPY)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Message'), 'Another question');
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText(`Bantay says: ${REPLY}`)).toBeTruthy();
    expect(screen.queryByText(CHAT_OFFLINE_COPY)).toBeNull();

    mockSendStreaming.mockResolvedValueOnce({ ok: false, reason: 'offline', steps: [] });
    await fireEvent.press(screen.getByRole('button', { name: 'Safety tips' }));
    expect(await screen.findByText(CHAT_OFFLINE_COPY)).toBeTruthy();
    await act(async () => {
      mockNetworkListener?.(false);
    });
    expect(screen.queryByText(CHAT_OFFLINE_COPY)).toBeNull();
  });

  it('announces the exact daily-limit copy once and replaces the composer', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    mockSendStreaming.mockResolvedValue(
      okResult({ quota_remaining: 0, reply: 'Daily limit reached.' })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(screen.getByRole('button', { name: "What's my daily limit?" }));

    expect(await screen.findByText(CHAT_DAILY_LIMIT_COPY)).toBeTruthy();
    expect(screen.getByTestId('bantay-chat-limit')).toBeTruthy();
    expect(screen.queryByLabelText('Message')).toBeNull();
    expect(sendButton().props.accessibilityState).toEqual({ disabled: true });
    expect(
      announce.mock.calls.filter(([message]) => message === CHAT_DAILY_LIMIT_COPY)
    ).toHaveLength(1);
    announce.mockRestore();
  });

  it('uses the exact per-minute copy and announces it once', async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
    mockSendStreaming.mockResolvedValueOnce({
      ok: false,
      reason: 'rate_limited',
      steps: [],
    });

    await render(<BantayChatScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Safety tips' }));

    expect(await screen.findByText(CHAT_MINUTE_LIMIT_COPY)).toBeTruthy();
    expect(
      announce.mock.calls.filter(([message]) => message === CHAT_MINUTE_LIMIT_COPY)
    ).toHaveLength(1);
    announce.mockRestore();
  });

  it('clears the chat and keeps history untouched with exact failure copy', async () => {
    await render(<BantayChatScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Safety tips' }));
    expect(await screen.findByLabelText(`Bantay says: ${REPLY}`)).toBeTruthy();

    mockClear.mockResolvedValueOnce(false);
    await fireEvent.press(screen.getByTestId('bantay-chat-clear'));
    await fireEvent.press(screen.getAllByRole('button', { name: 'Clear chat' }).at(-1)!);

    expect(await screen.findByText(CHAT_CLEAR_FAILURE_COPY)).toBeTruthy();
    expect(mockClear).toHaveBeenCalledWith('session-1');
    expect(screen.getByLabelText('You said: Safety tips')).toBeTruthy();
    expect(screen.getByLabelText(`Bantay says: ${REPLY}`)).toBeTruthy();

    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' }).at(-1)!);
    await waitFor(() => expect(screen.queryByText(CHAT_CLEAR_FAILURE_COPY)).toBeNull());
    expect(screen.queryByLabelText(`Bantay says: ${REPLY}`)).toBeNull();
  });

  it('shows one failure state per message and retries without a duplicate bubble', async () => {
    mockSendStreaming
      .mockResolvedValueOnce({ ok: false, reason: 'server', steps: [] })
      .mockResolvedValueOnce(okResult());

    await render(<BantayChatScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Safety tips' }));
    expect(await screen.findByText("Couldn't send. Try again.")).toBeTruthy();
    expect(screen.getAllByLabelText('You said: Safety tips')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Retry message' })).toHaveLength(1);
    expect(screen.queryByText(CHAT_FALLBACK_COPY)).toBeNull();
    expect(screen.queryByTestId('bantay-chat-answer')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Retry message' }));
    await waitFor(() =>
      expect(screen.getAllByLabelText(`Bantay says: ${REPLY}`)).toHaveLength(1)
    );
    expect(screen.getAllByLabelText('You said: Safety tips')).toHaveLength(1);
    expect(screen.queryByText("Couldn't send. Try again.")).toBeNull();
  });

  it('maps every action id to one labelled UI destination', () => {
    expect(Object.keys(CHAT_ACTION_LABELS)).toHaveLength(7);
    expect(Object.values(CHAT_ACTION_LABELS)).toEqual([
      'Open Bantay',
      'Security settings',
      'Send money',
      'See activity',
      'Pay bills',
      'Scheduled payments',
      'Contact support',
    ]);
  });

  it('builds the collapsed note only from source-check steps', () => {
    expect(formatCheckedNote()).toBeNull();
    expect(formatCheckedNote(['writing'])).toBeNull();
    expect(formatCheckedNote(['reading_alerts', 'checking_guide', 'writing'])).toBe(
      'Checked: security alerts · guide'
    );
  });

  it('opens the fixed support sheet for open_support without navigating', async () => {
    mockSendStreaming.mockResolvedValueOnce(
      okResult({ actions: ['open_support'], source: 'refusal' })
    );

    await render(<BantayChatScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Safety tips' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Contact support' }));

    expect(await screen.findByRole('header', { name: 'Contact support' })).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
