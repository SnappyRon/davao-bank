import React from 'react';
import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { DatePickerSheet } from '../components/DatePickerSheet';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../components/Sheet', () => {
  const React = jest.requireActual('react') as typeof import('react');
  const { View } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    Sheet: ({ visible, children }: { visible: boolean; children: ReactNode }) =>
      visible ? React.createElement(View, null, children) : null,
  };
});

describe('DatePickerSheet', () => {
  it('opens on the selected month and selects a labelled day', async () => {
    const onSelect = jest.fn();
    const onClose = jest.fn();
    await render(
      <DatePickerSheet
        visible
        value="2026-12-15"
        todayIso="2026-11-26"
        onSelect={onSelect}
        onClose={onClose}
      />
    );

    expect(screen.getByText('December 2026')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Tuesday, December 15, 2026' }));
    expect(onSelect).toHaveBeenCalledWith('2026-12-15');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('starts at the minimum month and disables earlier days', async () => {
    await render(
      <DatePickerSheet
        visible
        value=""
        todayIso="2026-11-26"
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByText('November 2026')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Previous month' }).props.accessibilityState
    ).toEqual(expect.objectContaining({ disabled: true }));
    expect(
      screen.getByRole('button', { name: 'Monday, November 2, 2026' }).props
        .accessibilityState
    ).toEqual(expect.objectContaining({ disabled: true }));
    expect(
      screen.getByRole('button', { name: 'Thursday, November 26, 2026' }).props
        .accessibilityState
    ).toEqual(expect.objectContaining({ disabled: false }));
  });

  it('navigates between months', async () => {
    await render(
      <DatePickerSheet
        visible
        value=""
        todayIso="2026-11-26"
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />
    );
    fireEvent.press(screen.getByRole('button', { name: 'Next month' }));
    await waitFor(() => expect(screen.getByText('December 2026')).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() => expect(screen.getByText('November 2026')).toBeTruthy());
  });

  it('renders nothing while closed', async () => {
    await render(
      <DatePickerSheet
        visible={false}
        value=""
        todayIso="2026-11-26"
        onSelect={jest.fn()}
        onClose={jest.fn()}
      />
    );
    expect(screen.queryByText('Choose target date')).toBeNull();
  });
});
