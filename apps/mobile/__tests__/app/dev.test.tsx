import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { useLocalSearchParams } from 'expo-router';
import { render, screen } from '@testing-library/react-native';

jest.mock('~/charts/Gallery', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/dev/ComponentGallery', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
jest.mock('~/dev/BandDemo', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());

import BandRoute from '../../app/(tabs)/(bills,members,votes,browse,search)/dev/band';
import ChartsRoute from '../../app/(tabs)/(bills,members,votes,browse,search)/dev/charts';
import ComponentsRoute from '../../app/(tabs)/(bills,members,votes,browse,search)/dev/components';

const g = globalThis as { __DEV__?: boolean };
const dev = g.__DEV__;
afterEach(() => {
  g.__DEV__ = dev;
});

describe('dev routes', () => {
  test('charts: the gallery with ?only in development', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ only: 'bill' } as never);
    await render(<ChartsRoute />);
    expect(JSON.parse(screen.getByTestId('screen:ChartGallery').props.children as string)).toEqual({ only: 'bill' });
  });

  test('charts: Not found in a release build', async () => {
    g.__DEV__ = false;
    await render(<ChartsRoute />);
    expect(screen.getByText('Not found')).toBeTruthy();
  });

  test('components: the gallery, ?only split by comma', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ only: 'Tabs,Select' } as never);
    await render(<ComponentsRoute />);
    expect(JSON.parse(screen.getByTestId('screen:ComponentGallery').props.children as string)).toEqual({ only: ['Tabs', 'Select'] });
  });

  test('components: no ?only shows every group', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({} as never);
    await render(<ComponentsRoute />);
    expect(JSON.parse(screen.getByTestId('screen:ComponentGallery').props.children as string)).toEqual({});
  });

  test('components: Not found in a release build', async () => {
    g.__DEV__ = false;
    await render(<ComponentsRoute />);
    expect(screen.getByText('Not found')).toBeTruthy();
  });

  test('band: a short title with its status, not refreshing, by default', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({} as never);
    await render(<BandRoute />);
    expect(JSON.parse(screen.getByTestId('screen:BandDemo').props.children as string)).toEqual({ title: 'short', status: true, refreshing: false });
  });

  test('band: ?title=long&status=off&refreshing=1', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ title: 'long', status: 'off', refreshing: '1' } as never);
    await render(<BandRoute />);
    expect(JSON.parse(screen.getByTestId('screen:BandDemo').props.children as string)).toEqual({ title: 'long', status: false, refreshing: true });
  });

  test('band: Not found in a release build', async () => {
    g.__DEV__ = false;
    await render(<BandRoute />);
    expect(screen.getByText('Not found')).toBeTruthy();
  });
});
