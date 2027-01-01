import { describe, expect, jest, test } from '@jest/globals';
import { usePathname } from 'expo-router';
import { render, screen } from '@testing-library/react-native';
import { NotFound } from './RouteStub';
import NotFoundRoute from '../app/+not-found';

describe('NotFound', () => {
  test('says so, with the path', async () => {
    jest.mocked(usePathname).mockReturnValue('/nope');
    await render(<NotFound />);
    expect(screen.getByText('Not found')).toBeTruthy();
    expect(screen.getByText('Nothing lives at /nope.')).toBeTruthy();
  });

  test.each([
    ['/(tabs)/(browse)/nope', '/nope'],
    ['/(tabs)/(bills)', '/'],
  ])('%s is shown without the groups, as %s', async (pathname, path) => {
    jest.mocked(usePathname).mockReturnValue(pathname);
    await render(<NotFound />);
    expect(screen.getByText(`Nothing lives at ${path}.`)).toBeTruthy();
  });

  test('NotFound is the +not-found route', async () => {
    expect(NotFoundRoute).toBe(NotFound);
    jest.mocked(usePathname).mockReturnValue('/x');
    await render(<NotFoundRoute />);
    expect(screen.getByRole('header', { name: 'Not found' })).toBeTruthy();
  });
});
