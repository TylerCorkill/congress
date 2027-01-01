import { describe, expect, jest, test } from '@jest/globals';
import { act, renderWithStore, screen } from '@congress/test-utils/native';
import { BandDemo, BAND_TITLES } from './BandDemo';

const refreshControl = () => screen.getByTestId('band-demo').props.refreshControl.props as { refreshing: boolean; onRefresh: () => void };

describe('BandDemo', () => {
  test('a short title with its status by default', async () => {
    await renderWithStore(<BandDemo />);
    expect(screen.getByRole('header', { name: BAND_TITLES.short })).toBeTruthy();
    expect(screen.getByText('Passed, 219 to 213.')).toBeTruthy();
    expect(refreshControl().refreshing).toBe(false);
  });

  test('a title over 95 characters, without a status', async () => {
    expect(BAND_TITLES.long.length).toBeGreaterThan(95);
    await renderWithStore(<BandDemo title="long" status={false} />);
    expect(screen.getByRole('header', { name: BAND_TITLES.long })).toBeTruthy();
    expect(screen.queryByText('Passed, 219 to 213.')).toBeNull();
  });

  test('a pull spins for three seconds', async () => {
    jest.useFakeTimers();
    await renderWithStore(<BandDemo />);
    await act(async () => refreshControl().onRefresh());
    expect(refreshControl().refreshing).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(refreshControl().refreshing).toBe(false);
    jest.useRealTimers();
  });

  test('held: spinning from the start', async () => {
    await renderWithStore(<BandDemo refreshing />);
    expect(refreshControl().refreshing).toBe(true);
  });
});
