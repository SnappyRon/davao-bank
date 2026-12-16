import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));

jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const RN = jest.requireActual('react-native');
  return {
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaView: RN.View,
  };
});

jest.mock('../lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(),
  },
}));

const mockFetchTimeline = jest.fn();
jest.mock('../hooks/usePhase8Contracts', () => {
  const actual = jest.requireActual('../hooks/usePhase8Contracts');
  return {
    ...actual,
    fetchSecurityTimeline: (query: unknown) => mockFetchTimeline(query),
  };
});

const mockShowConfirmation = jest.fn();
jest.mock('../hooks/useConfirmSheet', () => ({
  useConfirmSheet: () => ({
    showConfirmation: mockShowConfirmation,
    confirmSheet: null,
  }),
}));

const mockToastShow = jest.fn();
jest.mock('../components/Toast', () => ({
  ...jest.requireActual('../components/Toast'),
  useToast: () => ({ show: mockToastShow, dismiss: jest.fn() }),
}));

import { SecurityActivityScreen } from '../screens/SecurityActivityScreen';

declare const global: { IS_REACT_ACT_ENVIRONMENT?: boolean };
global.IS_REACT_ACT_ENVIRONMENT = true;

const makeEvent = (
  id: string,
  createdAt: string,
  overrides: Record<string, unknown> = {}
) => ({
  id,
  kind: 'new_device',
  severity: 'high',
  score: 10,
  facts: null,
  explanation: `Explanation ${id}`,
  explanation_source: 'template',
  status: 'open',
  related_transaction_id: null,
  created_at: createdAt,
  ...overrides,
});

const setTimeline = (events: unknown[]) => {
  mockFetchTimeline.mockImplementation((query: unknown) => {
    const opts =
      typeof query === 'number'
        ? { limit: query, offset: 0 }
        : (query as { limit?: number; offset?: number });
    const limit = opts.limit ?? 50;
    const offset = opts.offset ?? 0;
    return Promise.resolve({ data: events.slice(offset, offset + limit), error: null });
  });
};

describe('SecurityActivityScreen', () => {
  const NOW = new Date('2026-11-26T20:00:00Z');

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    jest.clearAllMocks();
    setTimeline([]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows the skeleton while loading and the disclaimer exactly once', async () => {
    mockFetchTimeline.mockReturnValue(new Promise(() => {}));

    const view = await render(<SecurityActivityScreen />);

    expect(view.getByTestId('security-activity-skeleton')).toBeTruthy();
    expect(
      view.getAllByText("Bantay AI can make mistakes. It can't move money.")
    ).toHaveLength(1);
  });

  it('groups consecutive same-kind events in one day and expands one row at a time', async () => {
    setTimeline([
      ...Array.from({ length: 3 }, (_, i) =>
        makeEvent(`mfa-${i}`, new Date(Date.now() - i * 60_000).toISOString(), {
          kind: 'mfa_changed',
        })
      ),
      makeEvent('device-1', new Date(Date.now() - 10 * 60_000).toISOString(), {
        explanation: 'Recent device check',
      }),
    ]);

    const view = await render(<SecurityActivityScreen />);
    expect(await view.findAllByTestId('bantay-timeline-row')).toHaveLength(2);
    expect(view.getByText('Two-step verification updated ×3')).toBeTruthy();
    const groupRow = view.getByRole('button', {
      name: /Two-step verification updated ×3, 3 events, Action needed, Expand/,
    });

    await fireEvent.press(groupRow);
    expect(view.getAllByTestId('bantay-timeline-detail')).toHaveLength(1);
    expect(view.getByText('Latest of 3 events')).toBeTruthy();

    await fireEvent.press(
      view.getByRole('button', {
        name: /New device sign-in, 1 event, Action needed, Expand/,
      })
    );
    expect(view.getAllByTestId('bantay-timeline-detail')).toHaveLength(1);
    expect(
      view.getByRole('button', {
        name: /Two-step verification updated ×3, 3 events, Action needed, Expand/,
      })
    ).toBeTruthy();
  });

  it('pages 20 rows at a time using the existing limit-only RPC', async () => {
    const events = Array.from({ length: 40 }, (_, i) =>
      makeEvent(`page-${i}`, new Date(2026, 10, 26 - i, 12, 0, 0).toISOString())
    );
    setTimeline(events);

    const view = await render(<SecurityActivityScreen />);
    expect(await view.findAllByTestId('bantay-timeline-row')).toHaveLength(20);
    expect(mockFetchTimeline).toHaveBeenCalledWith({ limit: 20, offset: 0 });

    await act(async () => {
      await (
        view.getByTestId('security-activity-list').props as {
          onEndReached?: () => Promise<void> | void;
        }
      ).onEndReached?.();
    });

    expect(mockFetchTimeline).toHaveBeenCalledWith({ limit: 20, offset: 20 });
    expect(mockFetchTimeline).toHaveBeenCalledTimes(2);

    await act(async () => {
      await (
        view.getByTestId('security-activity-list').props as {
          refreshControl?: { props: { onRefresh?: () => Promise<void> | void } };
        }
      ).refreshControl?.props.onRefresh?.();
    });
    expect(mockFetchTimeline).toHaveBeenCalledTimes(3);
    expect(mockFetchTimeline).toHaveBeenLastCalledWith({ limit: 20, offset: 0 });
  });

  it('filters by needs attention, sign-ins and account', async () => {
    setTimeline([
      makeEvent('device-open', new Date(2026, 10, 26, 12, 0, 0).toISOString()),
      makeEvent('payment-open', new Date(2026, 10, 25, 12, 0, 0).toISOString(), {
        kind: 'risky_payment_challenged',
      }),
      makeEvent('mfa-done', new Date(2026, 10, 24, 12, 0, 0).toISOString(), {
        kind: 'mfa_changed',
        status: 'confirmed_me',
      }),
    ]);

    const view = await render(<SecurityActivityScreen />);
    expect(await view.findAllByTestId('bantay-timeline-row')).toHaveLength(3);

    await fireEvent.press(view.getByRole('button', { name: 'Needs attention' }));
    await waitFor(() =>
      expect(view.getAllByTestId('bantay-timeline-row')).toHaveLength(2)
    );

    await fireEvent.press(view.getByRole('button', { name: 'Sign-ins' }));
    await waitFor(() =>
      expect(view.getAllByTestId('bantay-timeline-row')).toHaveLength(1)
    );
    expect(view.getByText('New device sign-in')).toBeTruthy();

    await fireEvent.press(view.getByRole('button', { name: 'Account' }));
    await waitFor(() =>
      expect(view.getAllByTestId('bantay-timeline-row')).toHaveLength(1)
    );
    expect(view.getByText('Two-step verification updated')).toBeTruthy();
  });

  it('renders an empty state when there are no events', async () => {
    const view = await render(<SecurityActivityScreen />);

    expect(await view.findByText('No security events')).toBeTruthy();
    expect(view.queryAllByTestId('bantay-timeline-row')).toHaveLength(0);
  });
});
