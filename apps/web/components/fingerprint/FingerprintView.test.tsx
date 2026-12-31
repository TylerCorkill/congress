import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { fingerprint, fingerprintPending, fpBill } from '@congress/test-utils/fixtures/fingerprint';
import { currentCongress } from '@congress/core/format';
import * as chrome from '../shell/Chrome';
import type { FingerprintParams } from '@congress/core/routeParams';
import { FingerprintView } from './FingerprintView';

jest.mock('../shell/Chrome', () => {
  const actual = jest.requireActual<typeof import('../shell/Chrome')>('../shell/Chrome');
  return { ...actual, useClock: jest.fn(actual.useClock) };
});

let stub: FetchStub;
afterEach(() => stub?.restore());

// The loaded aggregate is cached per Congress for the session, so each test uses its own Congress.
let next = 300;
const fresh = () => next++;
const params = (congress: number, over: Partial<FingerprintParams> = {}): FingerprintParams => ({ congress, scope: { party: '', state: '', chamber: '' }, area: '', offset: 0, ...over });
const serve = (congress: number, headers: Record<string, string> = {}) => stubFetch({ [`/api/fingerprint/${congress}`]: { body: fingerprint({ congress }), headers } });

describe('FingerprintView', () => {
  test('the whole Congress: totals, policy areas, by party and by state', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c)} />);
    expect(screen.getByText('Loading the fingerprint…')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Totals' })).toBeInTheDocument();
    const totals = screen.getByRole('region', { name: 'Totals' });
    expect(within(totals).getByText('Bills and resolutions')).toBeInTheDocument();
    expect(within(totals).getByText('Became law')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Legislative fingerprint' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'By policy area' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'By party' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'By state' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the bills list' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Democrats →' })).toHaveAttribute('href', `/fingerprint/${c}?party=D`);
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  });

  test('picking a policy-area tile and the area’s bill list with a Close link', async () => {
    const c = fresh();
    stub = serve(c);
    const { navigator } = renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'Totals' });
    const svg = screen.getAllByRole('img').find((e) => /policy area/.test(e.getAttribute('aria-label') || ''))!;
    svg.querySelector<SVGElement>('[style*="cursor"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('area='), { scroll: false });
  });

  test('an area in the URL lists its bills with sponsors, stage and paging', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { area: 'Taxation' })} />);
    const panel = await screen.findByRole('region', { name: 'Taxation bills' });
    expect(within(panel).getByRole('heading', { name: /Taxation/ })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'S. 100' })).toHaveAttribute('href', `/bill/${c}/s/100`);
    expect(within(panel).getByRole('link', { name: 'Ron Wyden' })).toHaveAttribute('href', '/member/W000779');
    expect(within(panel).getByRole('link', { name: 'Close' })).toHaveAttribute('href', `/fingerprint/${c}`);
  });

  test('an unknown area in the URL lists nothing', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { area: 'Nonexistent' })} />);
    await screen.findByRole('region', { name: 'Totals' });
    expect(screen.queryByRole('region', { name: /Nonexistent bills/ })).toBeNull();
  });

  test('a party: share of each area and by state', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { scope: { party: 'R', state: '', chamber: 'house' } })} />);
    expect(await screen.findByRole('region', { name: 'Share of each area' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'By state' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Republican fingerprint' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'By party' })).toBeNull();
  });

  test('a state: its delegation and the comparison', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { scope: { party: '', state: 'TX', chamber: '' } })} />);
    expect(await screen.findByRole('region', { name: 'Delegation' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Compared with the whole Congress' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Texas’s legislative fingerprint/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the Texas delegation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All states' })).toBeInTheDocument();
  });

  test('a party within a state, in one chamber', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { scope: { party: 'R', state: 'TX', chamber: 'senate' } })} />);
    expect(await screen.findByRole('region', { name: 'Texas Republicans' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Compared with all Republicans' })).toBeInTheDocument();
  });

  test('a state with nobody in the chosen scope says no bills', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { scope: { party: 'D', state: 'TX', chamber: 'house' } })} />);
    expect(await screen.findByText('No bills or resolutions in this scope.')).toBeInTheDocument();
    expect(screen.getByText('No one in this scope.')).toBeInTheDocument();
  });

  test('the scope bar changes the Congress, state, party and chamber', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c);
    const { navigator } = renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'Totals' });
    await user.click(screen.getByRole('button', { name: /Congress/ }));
    await user.click((await screen.findAllByRole('option'))[1]);
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/fingerprint\/\d+$/), { scroll: false });
    await user.click(screen.getByRole('radio', { name: /Republicans/ }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?party=R`, { scroll: false });
    await user.click(screen.getByRole('radio', { name: 'Senate' }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?chamber=senate`, { scroll: false });
    await user.click(screen.getByRole('radio', { name: 'House' }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?chamber=house`, { scroll: false });
    await user.click(screen.getByRole('radio', { name: 'Both' }));
    await user.click(screen.getByRole('radio', { name: 'All' }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}`, { scroll: false });
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'Texas' }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?state=TX`, { scroll: false });
  });

  test('the footer says when it was built and can rebuild', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c, { 'X-Fetched-At': String(Date.now() - 5 * 60_000) });
    renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'Totals' });
    await waitFor(() => expect(screen.getByText(/updated 5 minutes ago/)).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Rebuild' }));
    await waitFor(() => expect(stub.callsTo(`/api/fingerprint/${c}`).length).toBe(2));
    expect(stub.callsTo(`/api/fingerprint/${c}`)[1].query.get('fresh')).toBe('1');
  });

  test('demo mode needs a key', () => {
    const c = fresh();
    stub = stubFetch();
    renderWithStore(<FingerprintView {...params(c)} />, { config: { demoKey: true } });
    expect(screen.getByText(/needs a congress.gov API key/)).toBeInTheDocument();
    expect(stub.calls).toHaveLength(0);
  });

  test('while the server builds it shows progress', async () => {
    const c = fresh();
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { status: 202, body: fingerprintPending({ done: 25, total: 100 }) } });
    const { unmount } = renderWithStore(<FingerprintView {...params(c)} />);
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(await screen.findByText(/25 of 100 members/)).toBeInTheDocument();
    expect(screen.getByText(/first load of a Congress/)).toBeInTheDocument();
    unmount();
  });

  test('a build with no member total yet says it is listing members', async () => {
    const c = fresh();
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { status: 202, body: fingerprintPending({ done: 0, total: 0 }) } });
    const { unmount } = renderWithStore(<FingerprintView {...params(c)} />);
    expect(await screen.findByText('Listing the members of this Congress…')).toBeInTheDocument();
    unmount();
  });

  test('an error offers to try again', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { status: 500, body: { error: 'build failed' } } });
    renderWithStore(<FingerprintView {...params(c)} />);
    expect(await screen.findByText('build failed')).toBeInTheDocument();
    stub.restore();
    stub = serve(c);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Totals' })).toBeInTheDocument();
  });

  test('the state tile map can switch between per member and total', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c);
    const { unmount } = renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'By state' });
    expect(screen.getByText(/Bills per member of each state/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Total' }));
    expect(screen.getByText(/Bills sponsored by each state/)).toBeInTheDocument();
    unmount();
    const c2 = fresh();
    stub = serve(c2);
    renderWithStore(<FingerprintView {...params(c2, { scope: { party: 'D', state: '', chamber: '' } })} />);
    expect(await screen.findByText(/Bills per Democratic member/)).toBeInTheDocument();
  });

  test('House sponsors in an area list show their district', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { area: 'Health' })} />);
    expect(await screen.findByText('R-TX-19')).toBeInTheDocument();
  });

  test('independents: none, one or several', async () => {
    const c = fresh();
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { body: fingerprint({ congress: c, bills: [fpBill(), fpBill({ number: '2', member: 1 })] }) } });
    const first = renderWithStore(<FingerprintView {...params(c)} />);
    expect(await screen.findByText('No Independent sponsored a bill in this scope.')).toBeInTheDocument();
    first.unmount();
    const c2 = fresh();
    stub = stubFetch({ [`/api/fingerprint/${c2}`]: { body: fingerprint({ congress: c2, bills: [fpBill({ member: 3 }), fpBill({ member: 3, number: '2' })] }) } });
    renderWithStore(<FingerprintView {...params(c2)} />);
    expect(await screen.findByText(/Independents sponsored 2 bills/)).toBeInTheDocument();
  });

  test('a long area list is paged', async () => {
    const c = fresh();
    const bills = Array.from({ length: 60 }, (_, i) => fpBill({ number: String(i + 1), introduced: '2025-01-15' }));
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { body: fingerprint({ congress: c, bills }) } });
    renderWithStore(<FingerprintView {...params(c, { area: 'Taxation' })} />);
    const panel = await screen.findByRole('region', { name: 'Taxation bills' });
    expect(within(panel).getByRole('link', { name: 'Next' })).toHaveAttribute('href', expect.stringContaining('offset=50'));
  });

  test('the current Congress is cached for a day; no clock yet means no "updated" text', async () => {
    stub = stubFetch({ [`/api/fingerprint/${currentCongress()}`]: { status: 202, body: fingerprintPending() } });
    const first = renderWithStore(<FingerprintView {...params(currentCongress())} />);
    expect(await screen.findByText(/for a day/)).toBeInTheDocument();
    first.unmount();
    stub.restore();
    const c = fresh();
    stub = serve(c);
    jest.mocked(chrome.useClock).mockReturnValue(null);
    renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'Totals' });
    expect(screen.queryByText(/updated/)).toBeNull();
    jest.mocked(chrome.useClock).mockRestore();
  });
});
