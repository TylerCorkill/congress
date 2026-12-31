import { describe, expect, jest, test } from '@jest/globals';
import { usePathname } from 'expo-router';
import { render, screen } from '@testing-library/react-native';
import { NotFound, RouteStub } from './RouteStub';
import NotFoundRoute from '../app/+not-found';

describe('RouteStub', () => {
  test('shows the title, issue, path and parsed params', async () => {
    jest.mocked(usePathname).mockReturnValue('/thing/1');
    await render(<RouteStub title="Thing" issue="#29" parsed={{ id: 1 }} />);
    expect(screen.getByText('Thing')).toBeTruthy();
    expect(screen.getByText(/coming \(#29\)/)).toBeTruthy();
    expect(screen.getByText('/thing/1')).toBeTruthy();
    expect(screen.getByText(/"id": 1/)).toBeTruthy();
  });

  test('null params are Not found', async () => {
    jest.mocked(usePathname).mockReturnValue('/nope');
    await render(<RouteStub title="Thing" issue="#30" parsed={null} />);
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
