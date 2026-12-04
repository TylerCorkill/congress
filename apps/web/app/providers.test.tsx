import { afterEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/navigation';
import { LinkButton } from '@congress/ui';
import { useNavigator } from '@congress/core/nav';
import { useDemoKey } from '@congress/core/store';
import { render, screen } from '@congress/test-utils/render';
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
