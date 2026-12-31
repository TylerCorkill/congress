import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { useEffect } from 'react';
import userEvent from '@testing-library/user-event';
import { usePathname, useRouter } from 'next/navigation';
import { LinkButton } from '@congress/ui';
import { useTrack } from '@congress/core/analytics';
import { useNavigator } from '@congress/core/nav';
import { loadFailed, useAppDispatch, useDemoKey } from '@congress/core/store';
import { fireEvent, render, screen } from '@congress/test-utils/render';
import type { Umami } from '@/lib/analytics';
import { Providers } from './providers';

const useTestRouter = () => useRouter() as unknown as { push: jest.Mock; replace: jest.Mock };
afterEach(() => {
  useTestRouter().push.mockClear();
  useTestRouter().replace.mockClear();
});

function Probe() {
  const nav = useNavigator();
  const demo = useDemoKey();
  return (
    <>
      <span>{demo ? 'demo' : 'keyed'}</span>
      <button onClick={() => nav.push('/a', { scroll: false })}>push</button>
      <button onClick={() => nav.replace('/b')}>replace</button>
    </>
  );
}

describe('Providers', () => {
  test('seeds the store from config', () => {
    render(
      <Providers config={{ demoKey: true }}>
        <Probe />
      </Providers>,
    );
    expect(screen.getByText('demo')).toBeInTheDocument();
  });

  test('the navigator pushes and replaces through the Next router', async () => {
    const user = userEvent.setup();
    render(
      <Providers config={{ demoKey: false }}>
        <Probe />
      </Providers>,
    );
    await user.click(screen.getByText('push'));
    expect(useTestRouter().push).toHaveBeenCalledWith('/a', { scroll: false });
    await user.click(screen.getByText('replace'));
    expect(useTestRouter().replace).toHaveBeenCalledWith('/b', undefined);
  });

  test('React Aria links navigate through router.push', async () => {
    const user = userEvent.setup();
    render(
      <Providers config={{ demoKey: false }}>
        <LinkButton href="/members">Members</LinkButton>
      </Providers>,
    );
    await user.click(screen.getByRole('link', { name: 'Members' }));
    expect(useTestRouter().push).toHaveBeenCalledWith('/members', undefined);
  });
});

// Sends from its first effect, which runs before <Analytics> has started.
function Sender() {
  const track = useTrack();
  useEffect(() => track('rate-limit'), [track]);
  return <button onClick={() => track('copy-link')}>send</button>;
}

describe('Providers analytics', () => {
  const analytics = { websiteId: 'site-id', scriptUrl: 'https://stats.example/c.js' };
  afterEach(() => {
    delete window.umami;
    delete window.umamiBeforeSend;
  });

  test('without settings there is no script, and tracking does nothing', async () => {
    const track = jest.fn<Umami['track']>();
    window.umami = { track };
    render(
      <Providers config={{ demoKey: false }}>
        <Sender />
      </Providers>,
    );
    await userEvent.setup().click(screen.getByText('send'));
    expect(screen.queryByTestId('next-script')).not.toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  test('with settings, events wait for the script and then reach Umami', async () => {
    const page = (
      <Providers config={{ demoKey: false }} analytics={analytics}>
        <Sender />
      </Providers>
    );
    const { rerender } = render(page);
    expect(screen.getAllByTestId('next-script')).toHaveLength(1);
    expect(screen.getByTestId('next-script')).toHaveAttribute('data-website-id', 'site-id');
    const track = jest.fn<Umami['track']>();
    window.umami = { track };
    fireEvent.load(screen.getByTestId('next-script'));
    expect(track).toHaveBeenCalledTimes(1);
    rerender(page);
    await userEvent.setup().click(screen.getByText('send'));
    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenLastCalledWith('copy-link');
  });

  test('a script that fails leaves the page working', async () => {
    render(
      <Providers config={{ demoKey: false }} analytics={analytics}>
        <Sender />
      </Providers>,
    );
    fireEvent.error(screen.getByTestId('next-script'));
    const track = jest.fn<Umami['track']>();
    window.umami = { track };
    await userEvent.setup().click(screen.getByText('send'));
    expect(track).not.toHaveBeenCalled();
  });
});

function Fail() {
  const dispatch = useAppDispatch();
  return <button onClick={() => dispatch(loadFailed({ endpoint: 'getBill', status: 404 }))}>fail</button>;
}

describe('Providers page changes', () => {
  afterEach(() => {
    jest.mocked(usePathname).mockReturnValue('/');
    delete window.umami;
    delete window.umamiBeforeSend;
  });

  test('the store reports to Umami, again on a new path but not for a new query alone', async () => {
    const user = userEvent.setup();
    const track = jest.fn<Umami['track']>();
    window.umami = { track };
    const page = () => (
      <Providers config={{ demoKey: false }} analytics={{ websiteId: 'site-id', scriptUrl: 'https://stats.example/c.js' }}>
        <Fail />
      </Providers>
    );
    window.history.replaceState(null, '', '/');
    const { rerender } = render(page());
    fireEvent.load(screen.getByTestId('next-script'));
    await user.click(screen.getByText('fail'));
    expect(track.mock.calls).toEqual([['load-error', { endpoint: 'getBill', status: 404 }]]);
    // usePathname() leaves the query out, so a new one keeps the path.
    window.history.replaceState(null, '', '/?offset=20');
    rerender(page());
    await user.click(screen.getByText('fail'));
    expect(track).toHaveBeenCalledTimes(1);
    jest.mocked(usePathname).mockReturnValue('/members');
    rerender(page());
    await user.click(screen.getByText('fail'));
    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenLastCalledWith('load-error', { endpoint: 'getBill', status: 404 });
    window.history.replaceState(null, '', '/');
  });
});
