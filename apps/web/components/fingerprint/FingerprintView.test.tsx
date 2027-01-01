import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { fireEvent, renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { fingerprint, fingerprintEmpty, fingerprintPending, fpBill } from '@congress/test-utils/fixtures/fingerprint';
import { NO_AREA } from '@congress/core/fingerprint';
import { currentCongress, ordinal } from '@congress/core/format';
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
const many = (congress: number) => {
  const areas = Array.from({ length: 14 }, (_, i) => `Area ${String(i).padStart(2, '0')}`);
  const bills = areas.flatMap((_, area) => Array.from({ length: 14 - area }, (_, i) => fpBill({ area, number: `${area}${i}` })));
  return stubFetch({ [`/api/fingerprint/${congress}`]: { body: fingerprint({ congress, areas, bills }) } });
};
const barList = () => screen.getByRole('list', { name: 'Bills by subject' });
const barNames = () => within(barList()).getAllByRole('button').map((b) => b.textContent?.replace(/(\D)(\d+)$/, '$1, $2').replace(/, , /, ', '));
const bar = (name: string) => within(barList()).getByRole('button', { name: new RegExp(`^${name}`) });
const serve = (congress: number, headers: Record<string, string> = {}) => stubFetch({ [`/api/fingerprint/${congress}`]: { body: fingerprint({ congress }), headers } });

describe('FingerprintView', () => {
  test('the whole Congress: title, filters, tiles, subject bars, then the sections beside them', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c)} />);
    // said by the status line; under the rows it is only shown
    expect(screen.getByRole('status')).toHaveTextContent('Loading the fingerprint…');
    expect(screen.getAllByText('Loading the fingerprint…')).toHaveLength(2);
    const totals = await screen.findByRole('region', { name: 'Totals' });
    expect(screen.getByRole('heading', { level: 1, name: `What the ${ordinal(c)} Congress worked on` })).toBeInTheDocument();
    expect(screen.getByText(`Every bill and resolution introduced in the ${ordinal(c)} Congress, sorted by subject, state and party.`)).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the bills list' })).toBeInTheDocument();
    expect(within(totals).getAllByRole('term').map((t) => t.textContent)).toEqual(['Bills and resolutions', 'Members who introduced one', 'Passed a chamber', 'Became law']);
    expect(within(totals).getAllByRole('definition').map((t) => t.textContent)).toEqual(['6', '4', '3', '1']);
    expect(within(totals).getByText(/4 of the 4 members who served introduced one. 50% of the bills passed a chamber/)).toBeInTheDocument();
    expect(barNames()).toEqual(['Taxation, 3', 'Health, 2']);
    expect(screen.getByText(/All 2 policy areas\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '1 bill has no area yet.' })).toHaveAttribute('href', `/fingerprint/${c}?area=No+policy+area+yet`);
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(screen.getByRole('region', { name: 'By party' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'By state' })).toBeInTheDocument();
    const stages = within(screen.getByRole('list', { name: 'Where they stand' })).getAllByRole('listitem');
    expect(stages.map((li) => li.textContent?.replace(/, \d+$/, ''))).toEqual(['Introduced only', 'In committee', 'Passed a chamber', 'Became law']);
    expect(screen.getByRole('heading', { name: 'Introduced per month' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Bills introduced per month' })).toBeInTheDocument();
    // the answer is said, and the tab is named for the choice
    expect(screen.getByRole('status')).toHaveTextContent('6 bills and resolutions');
    expect(document.title).toBe(`What the ${ordinal(c)} Congress worked on | Congress`);
  });

  test('choosing a subject asks for its address, and choosing it again clears it', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c);
    const { navigator, track, unmount } = renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'Totals' });
    await user.click(bar('Taxation'));
    expect(track.mock.calls).toEqual([['chart', { chart: 'policy-areas', action: 'open' }]]);
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?area=Taxation`, { scroll: false });
    unmount();
    const chosen = renderWithStore(<FingerprintView {...params(c, { area: 'Taxation' })} />);
    await screen.findByRole('region', { name: 'Taxation' });
    expect(bar('Taxation')).toHaveAttribute('aria-pressed', 'true');
    await user.click(bar('Taxation'));
    expect(chosen.navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}`, { scroll: false });
  });

  test('a subject in the address lists its bills, with focus on their heading', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { area: 'Taxation' })} />);
    const panel = await screen.findByRole('region', { name: 'Taxation' });
    const heading = within(panel).getByRole('heading', { name: 'Taxation' });
    expect(heading).toHaveFocus();
    expect(within(panel).getByText('3 bills, Whole Congress')).toBeInTheDocument();
    expect(within(panel).getAllByTestId('bill-row')).toHaveLength(3);
        expect(within(panel).getByRole('link', { name: 'Close' })).toHaveAttribute('href', `/fingerprint/${c}`);
    const row = within(panel).getAllByTestId('bill-row')[0]!;
    expect(row).toHaveTextContent('H.R. 202');
    expect(row).toHaveTextContent('Ida Indie (I-VT)');
    expect(row).toHaveTextContent('Became law');
    expect(within(row).getByRole('link', { name: 'A tax bill' })).toHaveAttribute('href', `/bill/${c}/hr/202`);
    expect(within(row).getByRole('link', { name: 'Ida Indie' })).toHaveAttribute('href', '/member/I000001');
  });

  test('focus returns to the bar when the list goes, by Back or Close, and follows a new choice', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c);
    const view = (area: string) => <FingerprintView {...params(c, { area })} />;
    const { rerender } = renderWithStore(view(''));
    await screen.findByRole('region', { name: 'Totals' });
    await user.click(bar('Health'));
    rerender(view('Health'));
    const heading = screen.getByRole('heading', { name: 'Health' });
    expect(heading).toHaveFocus();
    // Back to another subject, not chosen here: the bar it came from, not the list
    rerender(view('Taxation'));
    expect(bar('Health')).toHaveFocus();
    // the list goes while focus is in it
    screen.getByRole('link', { name: 'Close' }).focus();
    rerender(view(''));
    expect(bar('Taxation')).toHaveFocus();
    // focus elsewhere is left alone
    rerender(view('Health'));
    screen.getByRole('button', { name: 'Rebuild' }).focus();
    rerender(view(''));
    expect(screen.getByRole('button', { name: 'Rebuild' })).toHaveFocus();
  });

  test('the bills with no area: the note opens their list, and focus returns to the note', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c);
    const view = (area: string) => <FingerprintView {...params(c, { area })} />;
    const { rerender } = renderWithStore(view(''));
    await screen.findByRole('region', { name: 'Totals' });
    const note = () => screen.getByRole('link', { name: '1 bill has no area yet.' });
    fireEvent.click(note(), { metaKey: true });
    await user.click(note());
    rerender(view(NO_AREA));
    const heading = screen.getByRole('heading', { name: NO_AREA });
    expect(heading).toHaveFocus();
    note().focus();
    await user.click(note());
    expect(heading).toHaveFocus();
    heading.blur();
    rerender(view(''));
    expect(note()).toHaveFocus();
  });

  test('an unknown subject in the address lists nothing', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { area: 'Nonexistent' })} />);
    await screen.findByRole('region', { name: 'Totals' });
    expect(screen.queryByRole('link', { name: 'Close' })).toBeNull();
    expect(screen.queryByTestId('bill-row')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('"Show all" opens the subjects after the twelfth, and closes them again', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = many(c);
    renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'Totals' });
    expect(barNames()).toHaveLength(12);
    expect(screen.getByText('The twelve largest of 14 policy areas.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(barNames()).toHaveLength(14);
    expect(screen.getByText('All 14 policy areas.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show the twelve largest' }));
    expect(barNames()).toHaveLength(12);
  });

  test('a later subject in the address starts open; closed, focus returns to "Show all"', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = many(c);
    const view = (area: string) => <FingerprintView {...params(c, { area })} />;
    const { rerender } = renderWithStore(view('Area 13'));
    await screen.findByRole('region', { name: 'Area 13' });
    expect(barNames()).toHaveLength(14);
    await user.click(screen.getByRole('button', { name: 'Show the twelve largest' }));
    screen.getByRole('link', { name: 'Close' }).focus();
    rerender(view(''));
    expect(screen.getByRole('button', { name: 'Show all' })).toHaveFocus();
  });

  test('a long list is paged, 50 to a page', async () => {
    const c = fresh();
    const bills = Array.from({ length: 60 }, (_, i) => fpBill({ number: String(i + 1) }));
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { body: fingerprint({ congress: c, bills }) } });
    const first = renderWithStore(<FingerprintView {...params(c, { area: 'Taxation' })} />);
    expect(await screen.findAllByTestId('bill-row')).toHaveLength(50);
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', `/fingerprint/${c}?area=Taxation&offset=50`);
    first.unmount();
    renderWithStore(<FingerprintView {...params(c, { area: 'Taxation', offset: 50 })} />);
    expect(await screen.findAllByTestId('bill-row')).toHaveLength(10);
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  });

  test('another page of a list moves to its heading', async () => {
    const c = fresh();
    const bills = Array.from({ length: 60 }, (_, i) => fpBill({ number: String(i + 1) }));
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { body: fingerprint({ congress: c, bills }) } });
    const view = (offset: number) => <FingerprintView {...params(c, { area: 'Taxation', offset })} />;
    const { rerender } = renderWithStore(view(0));
    const heading = await screen.findByRole('heading', { name: 'Taxation' });
    heading.blur();
    rerender(view(50));
    expect(heading).toHaveFocus();
  });

  const scoped = (c: number, scope: Partial<{ party: 'D' | 'R' | 'I' | ''; state: string; chamber: 'house' | 'senate' | '' }>) => (
    <FingerprintView {...params(c, { scope: { party: '', state: '', chamber: '', ...scope } })} />
  );
  const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const region = (name: string) => screen.getByRole('region', { name });
  const after = ['Where they stand', 'Introduced per month'];

  test.each([
    ['the whole Congress', {}, ['By state', 'By party']],
    ['one chamber', { chamber: 'house' as const }, ['By state', 'By party']],
    ['Democrats', { party: 'D' as const }, ['By state', 'Share of each area']],
    ['Republicans', { party: 'R' as const }, ['By state', 'Share of each area']],
    ['Independents', { party: 'I' as const }, ['By state', 'Share of each area']],
  ])('%s: its sections in order', async (_, scope, sections) => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(scoped(c, scope));
    await screen.findByRole('region', { name: 'Totals' });
    expect(headings()).toEqual(['By subject', ...sections, ...after]);
  });

  test.each([
    ['a state', { state: 'TX' }, ['Compared with the whole Congress', 'By party'], 'Delegation'],
    ['a party in a state', { state: 'TX', party: 'R' as const }, ['Compared with all Republicans'], 'Texas Republicans'],
  ])('%s: its sections in order, its members last but for the stages and months', async (_, scope, sections, members) => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(scoped(c, scope));
    await screen.findByRole('region', { name: 'Totals' });
    expect(headings()).toEqual(['By subject', ...sections, members, ...after]);
  });

  test('the whole Congress: the counts by party, the two-sided bars and the links to each party', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(scoped(c, {}));
    await screen.findByRole('region', { name: 'Totals' });
    const byParty = region('By party');
    const counts = within(byParty).getAllByRole('listitem').map((li) => li.textContent);
    expect(counts).toEqual(['Republicans 3', 'Democrats 2', 'Independents 1']);
    expect(within(byParty).getByRole('table')).toBeInTheDocument();
    expect(within(byParty).getByRole('link', { name: 'Democrats’ fingerprint' })).toHaveAttribute('href', `/fingerprint/${c}?party=D`);
    expect(within(byParty).getByRole('link', { name: 'Republicans’ fingerprint' })).toHaveAttribute('href', `/fingerprint/${c}?party=R`);
    expect(within(byParty).getByText('Independents sponsored 1 bill, not shown here.')).toBeInTheDocument();
    expect(within(byParty).getByRole('link', { name: 'Independents’ fingerprint' })).toHaveAttribute('href', `/fingerprint/${c}?party=I`);
  });

  test('no independents: the sentence says so, with no link', async () => {
    const c = fresh();
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { body: fingerprint({ congress: c, bills: [fpBill()] }) } });
    renderWithStore(scoped(c, {}));
    expect(await screen.findByText('No Independent sponsored a bill in this scope.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Independents’ fingerprint' })).toBeNull();
  });

  test('the map opens on total bills and can show bills per member, territories included', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c);
    renderWithStore(scoped(c, {}));
    await screen.findByRole('region', { name: 'Totals' });
    const map = region('By state');
    const texas = () => within(map).getByRole('link', { name: /^TX/ });
    expect(within(map).getByRole('radio', { name: 'Total' })).toBeChecked();
    expect(texas()).toHaveAttribute('href', `/fingerprint/${c}?state=TX`);
    expect(texas()).toHaveTextContent('TX 3');
    expect(within(map).getByRole('link', { name: /^GU/ })).toHaveAttribute('href', `/fingerprint/${c}?state=GU`);
    expect(within(map).getByText('bills')).toBeInTheDocument();
    await user.click(within(map).getByRole('radio', { name: 'Per member' }));
    expect(texas()).toHaveTextContent('TX 1.5');
    expect(within(map).getByText('bills per member')).toBeInTheDocument();
    expect(within(map).getByText(/Bills per member of each state/)).toBeInTheDocument();
  });

  test('a party: its share of each area, against half', async () => {
    const c = fresh();
    const bills = [...Array.from({ length: 15 }, (_, i) => fpBill({ number: `${i}`, member: 1 })), ...Array.from({ length: 5 }, (_, i) => fpBill({ number: `9${i}` }))];
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { body: fingerprint({ congress: c, bills }) } });
    renderWithStore(scoped(c, { party: 'R' }));
    await screen.findByRole('region', { name: 'Totals' });
    const share = region('Share of each area');
    expect(within(share).getByRole('listitem')).toHaveTextContent('Taxation75%');
    expect(within(share).getByText('The line marks half.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'By party' })).toBeNull();
  });

  test('a state: the comparison, the two-sided bars and its members by name', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(scoped(c, { state: 'TX' }));
    await screen.findByRole('region', { name: 'Totals' });
    expect(screen.getByRole('heading', { level: 1, name: 'What Texas worked on' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the Texas delegation' })).toBeInTheDocument();
    const compare = region('Compared with the whole Congress');
    expect(within(compare).getByText('The line marks the share for the whole Congress.')).toBeInTheDocument();
    expect(within(compare).getAllByRole('listitem')[0]).toHaveTextContent(/\d+% vs \d+%/);
    expect(within(region('By party')).queryByText('Republicans', { selector: 'li b' })).toBeNull();
    expect(within(region('By party')).getByRole('link', { name: 'Republicans’ fingerprint' })).toHaveAttribute('href', `/fingerprint/${c}?party=R&state=TX`);
    const members = region('Delegation');
    const rows = within(members).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Jodey C. Arrington (R-TX)2 bills, House, District 19, most in Health');
    expect(rows[1]).toHaveTextContent('John Cornyn (R-TX)1 bill, Senate, most in Taxation');
    expect(within(members).getByRole('link', { name: 'John Cornyn' })).toHaveAttribute('href', '/member/C001056');
    expect(within(members).queryByRole('img')).toBeNull();
  });

  test('a party within a state, in one chamber', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(scoped(c, { party: 'R', state: 'TX', chamber: 'senate' }));
    await screen.findByRole('region', { name: 'Totals' });
    expect(within(region('Texas Republicans')).getAllByRole('listitem')).toHaveLength(1);
    expect(region('Compared with all Republicans')).toBeInTheDocument();
  });

  test('a state with nobody in it has the notice and no sections', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(scoped(c, { state: 'WY' }));
    await waitFor(() => expect(screen.getAllByText('No bills or resolutions for this choice.')).toHaveLength(2));
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  test('a choice with no bills: tiles of zero and one notice', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { scope: { party: 'D', state: 'TX', chamber: 'house' } })} />);
    await waitFor(() => expect(screen.getAllByText('No bills or resolutions for this choice.')).toHaveLength(2));
    expect(within(screen.getByRole('region', { name: 'Totals' })).getAllByRole('definition').map((d) => d.textContent)).toEqual(['0', '0', '0', '0']);
    expect(screen.queryByRole('list', { name: 'Where they stand' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'By subject' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Rebuild' })).toBeInTheDocument();
  });

  test('the four filters change the Congress, party, state and chamber', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = serve(c);
    const { navigator } = renderWithStore(<FingerprintView {...params(c)} />);
    await screen.findByRole('region', { name: 'Totals' });
    const choose = async (field: RegExp, option: string | RegExp) => {
      await user.click(screen.getByRole('button', { name: field }));
      await user.click(await screen.findByRole('option', { name: option }));
    };
    await choose(/Congress$/, /^93rd, 1973 to 1974/);
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/93', { scroll: false });
    await choose(/Party$/, 'Republican');
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?party=R`, { scroll: false });
    await choose(/Chamber$/, 'Senate');
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?chamber=senate`, { scroll: false });
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'Guam' }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/fingerprint/${c}?state=GU`, { scroll: false });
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
    expect(screen.getByText('An API key is needed')).toBeInTheDocument();
    expect(screen.getByText(/needs a congress.gov API key/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get a free key' })).toBeInTheDocument();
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
    await waitFor(() => expect(screen.getAllByText('Listing the members of this Congress…')).toHaveLength(2));
    unmount();
  });

  test('an error offers to try again', async () => {
    const user = userEvent.setup();
    const c = fresh();
    stub = stubFetch({ [`/api/fingerprint/${c}`]: { status: 500, body: { error: 'build failed' } } });
    renderWithStore(<FingerprintView {...params(c)} />);
    expect(await screen.findByText('build failed')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('The fingerprint didn’t load');
    stub.restore();
    stub = serve(c);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Totals' })).toBeInTheDocument();
  });

  test('a House sponsor is told by party and state, without the district', async () => {
    const c = fresh();
    stub = serve(c);
    renderWithStore(<FingerprintView {...params(c, { area: 'Health' })} />);
    expect((await screen.findAllByTestId('bill-row'))[0]).toHaveTextContent('Jodey C. Arrington (R-TX)');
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

  // last: it caches an empty aggregate for the current Congress
  test('a new Congress with nothing yet leads to the one before', async () => {
    stub = stubFetch({ [`/api/fingerprint/${currentCongress()}`]: { body: fingerprintEmpty({ congress: currentCongress() }) } });
    renderWithStore(<FingerprintView {...params(currentCongress())} />);
    expect(await screen.findAllByText(`congress.gov lists no bills or resolutions for the ${ordinal(currentCongress())} Congress yet.`)).toHaveLength(2);
    expect(screen.getByRole('link', { name: `See the ${ordinal(currentCongress() - 1)} Congress` })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Totals' })).toBeNull();
  });
});
