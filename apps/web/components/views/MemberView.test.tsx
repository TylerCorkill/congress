import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/render';
import { congressApi } from '@congress/api/generated';
import { senateApi } from '@congress/core/store/senateApi';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { memberDetail, memberDetailSparse, memberEnvelope, FOURTEEN_SUBJECTS, sponsoredCareer, sponsoredEnvelope, sponsoredItem, sponsoredItemSparse } from '@congress/test-utils/fixtures/members';
import type { MemberParams } from '@congress/core/routeParams';
import { MemberView } from './MemberView';

let stub: FetchStub;
afterEach(() => stub?.restore());

const props = (over: Partial<MemberParams> = {}): MemberParams => ({ id: 'W000779', tab: 'sponsored', offset: 0, fp: 0, ...over });
const M = '/api/cg/member/W000779';

const heading = () => screen.findByRole('heading', { name: 'What they work on' });
const bar = (subject: string) => screen.getByRole('button', { name: new RegExp(`^${subject}\\s?, `) });
const findBar = (subject: string) => screen.findByRole('button', { name: new RegExp(`^${subject}\\s?, `) });
const rows = () => screen.queryAllByTestId('bill-row').length;
const list = (bills: ReturnType<typeof sponsoredCareer>) => routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(bills, { pagination: { count: bills.length } }) } });

const items = [
  sponsoredItem(),
  sponsoredItem({ number: '101', title: 'Another tax bill', introducedDate: '2024-03-01', congress: 118 }),
  sponsoredItem({ number: '102', title: 'A health bill', policyArea: { name: 'Health' }, latestAction: { actionDate: '2025-03-01', text: 'Became Public Law No: 119-1.' } }),
  sponsoredItemSparse(),
];

const routes = (over: StubRoutes = {}): StubRoutes => ({
  [M]: { body: memberEnvelope() },
  [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(items, { pagination: { count: 1200 } }) },
  [`${M}/cosponsored-legislation`]: { body: { cosponsoredLegislation: [sponsoredItem({ number: '900', title: 'Cosponsored bill' })], pagination: { count: 3400 } } },
  ...over,
});

// Asks again for everything the page has asked for, past the cache, as a refetch does.
const again = (store: ReturnType<typeof renderWithStore>['store']) =>
  act(async () => {
    for (const api of [congressApi, senateApi]) {
      for (const q of Object.values(store.getState()[api.reducerPath].queries)) {
        const endpoint = api.endpoints[q!.endpointName as never] as unknown as { initiate: (a: unknown, o: object) => Parameters<typeof store.dispatch>[0] };
        store.dispatch(endpoint.initiate(q!.originalArgs, { forceRefetch: true, subscribe: false }));
      }
    }
  });

describe('MemberView', () => {
  test('shows the member: title band, facts, terms, sponsored list and subjects', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    renderWithStore(<MemberView {...props()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading member…');
    expect(document.title).toMatch(/^Member \w+ \| Congress$/);
    expect(screen.getByRole('heading', { level: 1, name: 'Member' })).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ron Wyden' })).toBeInTheDocument();
    expect(document.title).toBe('Ron Wyden | Congress');
    expect(screen.getByRole('img', { name: 'Portrait of Ron Wyden' })).toBeInTheDocument();
    expect(screen.getByText('Senator, Oregon')).toBeInTheDocument();
    expect(screen.getByText('Democratic, in the Senate since 2025')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/member/W000779');
    expect(screen.getByRole('heading', { level: 2, name: 'At a glance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Terms' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'www.wyden.senate.gov' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: '(202) 224-5244' })).toHaveAttribute('href', 'tel:2022245244');
    expect(screen.getByRole('link', { name: '(202) 224-5244' })).not.toHaveAttribute('target');
    expect(screen.getByRole('link', { name: 'Members from Oregon' })).toHaveAttribute('href', '/members?state=OR');
    expect(screen.getByText('221 Dirksen Senate Office Building')).toBeInTheDocument();
    expect(screen.getByText('Chair, 118th Congress')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Legislation' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sponsored, 1,200' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('A bill sponsored by the member')).toBeInTheDocument();
    expect(await heading()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Older' })).toBeInTheDocument();
  }, 15_000);

  test('choosing a bar lists its bills; again, or Show all, brings the list back', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    const { track } = renderWithStore(<MemberView {...props()} />);
    const taxation = await findBar('Taxation');
    expect(taxation).toHaveAttribute('aria-pressed', 'false');
    await user.click(taxation);
    // the chart, never the subject
    expect(track.mock.calls).toEqual([['chart', { chart: 'policy-areas', action: 'open' }]]);
    // the reader is taken to the list's note
    const note = screen.getByText('2 bills and resolutions on Taxation from the 118th to the 119th Congress.');
    expect(note).toHaveFocus();
    expect(bar('Taxation')).toHaveAttribute('aria-pressed', 'true');
    expect(rows()).toBe(2);
    await user.click(bar('Taxation'));
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(rows()).toBe(4);
    // choosing it again returns the reader to the tab
    expect(screen.getByRole('tab', { name: /^Sponsored/ })).toHaveFocus();
    await user.click(bar('Health'));
    expect(rows()).toBe(1);
    screen.getByRole('button', { name: 'Show all' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(screen.getByRole('tab', { name: /^Sponsored/ })).toHaveFocus();
    expect(bar('Health')).toHaveAttribute('aria-pressed', 'false');
  }, 15_000);

  test.each<[string, string, [string | null, number][], number[]]>([
    ['a House member', 'A000375', [['Taxation', 9], ['Health', 4], [null, 2]], [119]],
    ['a senator', 'W000779', FOURTEEN_SUBJECTS, [119, 117]],
    ['a former member', 'M001165', [['Congress', 11], [null, 6], ['Taxation', 5]], [118]],
  ])('%s (%s): every bar’s number is the number of bills it lists', async (_, __, spread, congresses) => {
    const bills = congresses.flatMap((c, i) => sponsoredCareer(spread, c, i * 500));
    stub = stubFetch(list(bills));
    renderWithStore(<MemberView {...props()} />);
    await heading();
    const more = screen.queryByRole('button', { name: 'Show all subjects' });
    if (more) fireEvent.click(more);
    let listed = 0;
    for (const [area, n] of spread) {
      if (area == null) fireEvent.click(screen.getByRole('button', { name: 'List them' }));
      else {
        expect(bar(area)).toHaveAccessibleName(new RegExp(`^${area}\\s?, ${n * congresses.length}$`));
        fireEvent.click(bar(area));
      }
      expect(rows()).toBe(n * congresses.length);
      listed += rows();
    }
    expect(listed).toBe(bills.length);
  }, 60_000);

  test('twelve subjects first; "Show all subjects" opens the rest and moves to them', async () => {
    const user = userEvent.setup();
    stub = stubFetch(list(sponsoredCareer(FOURTEEN_SUBJECTS)));
    renderWithStore(<MemberView {...props()} />);
    await findBar('Subject A');
    expect(screen.getByText(/Showing the twelve largest of 14 policy areas\. 3 have no policy area yet\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Subject M, / })).toBeNull();
    screen.getByRole('button', { name: 'Show all subjects' }).focus();
    await user.keyboard('{Enter}');
    expect(bar('Subject M')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Show all subjects' })).toBeNull();
    expect(screen.queryByText(/Showing the twelve largest/)).toBeNull();
  }, 20_000);

  test('the bills with no policy area are listed, and put away, by "List them"', async () => {
    const user = userEvent.setup();
    stub = stubFetch(list(sponsoredCareer([['Health', 2], [null, 3]])));
    renderWithStore(<MemberView {...props()} />);
    await findBar('Health');
    await user.click(screen.getByRole('button', { name: 'List them' }));
    expect(screen.getByText('3 bills and resolutions with no policy area yet, in the 119th Congress.')).toHaveFocus();
    expect(rows()).toBe(3);
    await user.click(screen.getByRole('button', { name: 'List them' }));
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(rows()).toBe(5);
  });

  test('a career past the load limit says so, and its bars match their lists', async () => {
    // full pages of 250, so the cap on pages is what stops the load; the oldest Congress is cut off part way
    const page = (offset: number) => sponsoredCareer([['Taxation', 3], [null, 247]], 119 - Math.floor(offset / 1000), offset);
    stub = stubFetch(
      routes({
        [M]: { body: memberEnvelope(memberDetail({ sponsoredLegislation: { count: 4000 } })) },
        [`${M}/sponsored-legislation`]: (c) => ({ body: sponsoredEnvelope(page(Number(c.query.get('offset'))), { pagination: { count: 4000, next: 'x' } }) }),
      }),
    );
    renderWithStore(<MemberView {...props()} />);
    expect(
      await screen.findByText(/^The most recent 2,000 bills and resolutions, from the 118th to the 119th Congress, by policy area\. Older ones are not counted\./, {}, { timeout: 30_000 }),
    ).toBeInTheDocument();
    expect(bar('Taxation')).toHaveAccessibleName(/^Taxation\s?, 24$/);
    fireEvent.click(bar('Taxation'));
    expect(rows()).toBe(24);
  }, 60_000);

  test('choosing a Congress or a tab clears the chosen subject', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    const { navigator, rerender } = renderWithStore(<MemberView {...props()} />);
    await user.click(await findBar('Health'));
    await user.click(screen.getByRole('button', { name: /Congress/ }));
    const options = await screen.findAllByRole('option');
    await user.click(options[options.length - 1]);
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779?fp=118', { scroll: false });
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    await user.click(bar('Health'));
    await user.click(screen.getByRole('tab', { name: /^Cosponsored/ }));
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    // and so does an address changed from outside (Back)
    await user.click(bar('Health'));
    rerender(<MemberView {...props({ fp: 119 })} />);
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
  }, 20_000);

  test('the comparison links make one sentence', async () => {
    stub = stubFetch(routes());
    renderWithStore(<MemberView {...props()} />);
    const link = await screen.findByRole('link', { name: 'Oregon Democrats' });
    expect(link.parentElement).toHaveTextContent('In the 119th Congress, compare with Oregon, Oregon Democrats, all Democrats or the whole 119th Congress.');
    expect(screen.getByRole('heading', { name: 'Where they stand' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Introduced per Congress' })).toBeInTheDocument();
  });

  test('Show all on the Cosponsored tab goes back to that tab', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<MemberView {...props({ tab: 'cosponsored' })} />);
    await user.click(await findBar('Taxation'));
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getByRole('tab', { name: /^Cosponsored/ })).toHaveFocus();
  }, 15_000);

  test('focus stays by the pager when its link goes away', async () => {
    stub = stubFetch(routes());
    const { rerender } = renderWithStore(<MemberView {...props({ offset: 50 })} />);
    await screen.findByRole('link', { name: 'Newer' });
    rerender(<MemberView {...props({ offset: 0 })} />);
    expect(screen.queryByRole('link', { name: 'Newer' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Pages' }).parentElement).toHaveFocus();
    // focus that is somewhere else is left there
    const tab = screen.getByRole('tab', { name: /^Sponsored/ });
    tab.focus();
    rerender(<MemberView {...props({ offset: 50 })} />);
    expect(tab).toHaveFocus();
  }, 15_000);

  test('a list still being read is said by a line that was there before', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    const { rerender } = renderWithStore(<MemberView {...props()} />);
    await screen.findByRole('heading', { level: 1, name: 'Ron Wyden' });
    const release = stub.hold();
    await user.click(screen.getByRole('tab', { name: /Cosponsored/ }));
    rerender(<MemberView {...props({ tab: 'cosponsored' })} />);
    const [line, rows] = await screen.findAllByText('Loading bills…');
    expect(line).toHaveAttribute('role', 'status');
    expect(rows).not.toHaveAttribute('role');
    release();
    await waitFor(() => expect(line).toBeEmptyDOMElement());
  });

  test('the Cosponsored tab lists their cosponsored bills', async () => {
    stub = stubFetch(routes());
    renderWithStore(<MemberView {...props({ tab: 'cosponsored' })} />);
    expect(await screen.findByText('Cosponsored bill')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Cosponsored/ })).toHaveAttribute('aria-selected', 'true');
  });

  test('sponsored and cosponsored rows say what happened in words', async () => {
    stub = stubFetch(routes());
    const { rerender } = renderWithStore(<MemberView {...props()} />);
    const row = async (title: string) => (await screen.findByText(title)).closest('li')!;
    expect(await row('A health bill')).toHaveTextContent('It became law.Mar 1, 2025');
    expect(await row('A health bill')).not.toHaveTextContent('Public Law');
    rerender(<MemberView {...props({ tab: 'cosponsored' })} />);
    expect(await row('Cosponsored bill')).toHaveTextContent('The Senate sent it to the Committee on Finance.Feb 1, 2025');
  });

  test('official wording stops at three lines', async () => {
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem({ latestAction: { actionDate: '2025-02-01', text: 'Something nobody has worded before.' } })], { pagination: { count: 1 } }) } }));
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByText('Something nobody has worded before.')).toHaveClass('line-clamp-3');
  });

  test('switching tabs navigates', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    const { navigator } = renderWithStore(<MemberView {...props()} />);
    await screen.findByRole('heading', { level: 1 });
    await user.click(await screen.findByRole('tab', { name: /Cosponsored/ }));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('tab=cosponsored'), expect.anything());
  });

  test('demo mode replaces the subjects with a key notice', async () => {
    stub = stubFetch(routes());
    renderWithStore(<MemberView {...props()} />, { config: { demoKey: true } });
    expect(await screen.findByText(/What they work on needs/)).toBeInTheDocument();
  });

  test('another page loading dims the old rows', async () => {
    stub = stubFetch(routes());
    const { rerender } = renderWithStore(<MemberView {...props()} />);
    const list = () => screen.getAllByTestId('bill-row')[0]!.closest('[aria-busy], .opacity-60');
    await screen.findByText('A bill sponsored by the member');
    expect(list()).toBeNull();
    const release = stub.hold();
    rerender(<MemberView {...props({ offset: 50 })} />);
    expect(list()).toHaveClass('opacity-60');
    expect(list()).toHaveAttribute('aria-busy', 'true');
    release();
    await waitFor(() => expect(list()).toBeNull());
  });

  test('a page with only amendments says so and keeps the pager; the counts say what they count', async () => {
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(Array.from({ length: 50 }, (_, i) => ({ congress: 119, amendmentNumber: String(i) }) as never), { pagination: { count: 200 } }) } }));
    renderWithStore(<MemberView {...props({ offset: 50 })} />);
    expect(await screen.findByText('This page of the list has only amendments.')).toBeInTheDocument();
    expect(screen.queryByText('No sponsored bills.')).toBeNull();
    expect(screen.getByText('Counts and pages include amendments. Only bills and resolutions are listed.')).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 4')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Older' })).toBeInTheDocument();
  });

  test('a member with no portrait or sponsored bills: a plain band, no frames, an empty list', async () => {
    stub = stubFetch({
      '/api/cg/member/X000001': { body: memberEnvelope(memberDetailSparse({ state: undefined })) },
      '/api/cg/member/X000001/sponsored-legislation': { body: sponsoredEnvelope([], { pagination: { count: 0 } }) },
      '/api/cg/member/X000001/cosponsored-legislation': { body: { cosponsoredLegislation: [], pagination: { count: 0 } } },
    });
    const { rerender } = renderWithStore(<MemberView {...props({ id: 'X000001' })} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Jane Doe' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(await screen.findByText('No sponsored bills.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'At a glance' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Terms' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'What they work on' })).toBeNull();
    rerender(<MemberView {...props({ id: 'X000001', tab: 'cosponsored' })} />);
    expect(await screen.findByText('No cosponsored bills.')).toBeInTheDocument();
  });

  test('a former House member: the seat, the years served and each term', async () => {
    stub = stubFetch({
      '/api/cg/member/A000375': {
        body: memberEnvelope(
          memberDetail({
            bioguideId: 'A000375',
            directOrderName: 'Jodey Arrington',
            currentMember: false,
            state: 'Texas',
            officialWebsiteUrl: undefined,
            addressInformation: undefined,
            leadership: undefined,
            sponsoredLegislation: { count: 0 },
            terms: [
              { chamber: 'House of Representatives', congress: 115, startYear: 2017, endYear: 2019, district: 19, stateCode: 'TX' },
              { chamber: 'House of Representatives', congress: 116, startYear: 2019, endYear: 2025, district: 13, stateCode: 'TX' },
            ],
          }),
        ),
      },
      '/api/cg/member/A000375/sponsored-legislation': { body: sponsoredEnvelope([], { pagination: { count: 0 } }) },
    });
    renderWithStore(<MemberView {...props({ id: 'A000375' })} />);
    expect(await screen.findByText('Former representative, Texas district 13')).toBeInTheDocument();
    expect(screen.getByText(/served in the House from 2017 to 2025/)).toBeInTheDocument();
    expect(screen.getByText('District 19, 115th Congress')).toBeInTheDocument();
    expect(screen.getByText('2019 to 2025')).toBeInTheDocument();
  });

  test('a member the API does not have says so, with nothing to retry', async () => {
    stub = stubFetch({ [M]: { status: 404, body: { error: 'Member not found' } } });
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Member not found/);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Member']);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  test('an empty answer is a member not found too', async () => {
    stub = stubFetch({ [M]: { body: {} } });
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Member not found');
  });

  test('a failed member can be tried again', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ [M]: { status: 500, body: { error: 'member down' } } });
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/This member can’t be shown.*member down/);
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Member']);
    const before = stub.calls.length;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });

  test('a failed list shows the error in the tab and can be tried again', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'list down' } } }));
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByText('These bills can’t be shown')).toBeInTheDocument();
    const before = stub.calls.length;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });

  test('a chosen Congress scopes the subjects and the picker can return to all', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    const { navigator } = renderWithStore(<MemberView {...props({ fp: 119 })} />);
    await heading();
    await user.click(await screen.findByRole('button', { name: /Congress/ }));
    await user.click(await screen.findByRole('option', { name: /All congresses/ }));
    expect(navigator.push).toHaveBeenCalled();
  }, 15_000);

  test('one usable Congress has no picker: the note names it', async () => {
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem()], { pagination: { count: 1 } }) } }));
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByText('1 bill or resolution introduced in the 119th Congress, by policy area.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Congress$/ })).toBeNull();
  });

  test('sponsored items without a type (amendments) are left out and leave no section', async () => {
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem({ type: undefined, title: 'Typeless item' })], { pagination: { count: 1 } }) } }));
    renderWithStore(<MemberView {...props()} />);
    await screen.findByRole('heading', { level: 1, name: 'Ron Wyden' });
    await waitFor(() => expect(screen.queryByText(/Loading .* sponsored items…/)).toBeNull());
    expect(screen.queryByText('Typeless item')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'What they work on' })).toBeNull();
  });

  test('a small member shows the short loading message; a failed load of the subjects shows its error', async () => {
    stub = stubFetch(routes({ [M]: { body: memberEnvelope(memberDetail({ sponsoredLegislation: { count: 4 } })) }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(items, { pagination: { count: 4 } }), delay: 50 } }));
    const release = stub.hold(`${M}/sponsored-legislation`);
    const { unmount } = renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByText('Loading sponsored bills…')).toBeInTheDocument();
    release();
    unmount();
    stub.restore();
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'fp failed' } } }));
    renderWithStore(<MemberView {...props({ id: 'W000779' })} />);
    await waitFor(() => expect(screen.getAllByText(/fp failed|500/).length).toBeGreaterThan(1));
  });

  test('a chosen subject lists 100 at a time', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 120 }, (_, i) => sponsoredItem({ number: String(i + 1), title: `Tax bill ${i + 1}`, latestAction: undefined }));
    stub = stubFetch(list(many));
    renderWithStore(<MemberView {...props()} />);
    await user.click(await findBar('Taxation'));
    expect(screen.getByText(/Showing 100 of 120/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show 20 more' }));
    expect(screen.queryByText(/Showing 100 of 120/)).toBeNull();
    // the button is gone: focus is on the first bill it added
    expect(screen.getByRole('link', { name: 'Tax bill 101' })).toHaveFocus();
  }, 15_000);

  test('Show more keeps its button while there is more', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 220 }, (_, i) => sponsoredItem({ number: String(i + 1), title: `Tax bill ${i + 1}` }));
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(many, { pagination: { count: 220 } }) } }));
    renderWithStore(<MemberView {...props()} />);
    await user.click(await findBar('Taxation'));
    await user.click(screen.getByRole('button', { name: 'Show 100 more' }));
    expect(screen.getByRole('button', { name: 'Show 20 more' })).toHaveFocus();
  }, 30_000);
});

describe('MemberView after a refresh that failed', () => {
  test('keeps the member and the list, says so, and trying again clears it', async () => {
    stub = stubFetch(routes());
    const { store } = renderWithStore(<MemberView {...props()} />);
    await screen.findByText('A bill sponsored by the member');
    stub.set({ [M]: { status: 500, body: { error: 'Upstream is down' } }, [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'Upstream is down' } } });
    await again(store);
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Ron Wyden' })).toBeInTheDocument();
    expect(screen.getByText('A bill sponsored by the member')).toBeInTheDocument();
    expect(screen.queryByText('These bills can’t be shown')).toBeNull();
    stub.set(routes());
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
  });

  test('says so when only the list failed to refresh', async () => {
    stub = stubFetch(routes());
    const { store } = renderWithStore(<MemberView {...props()} />);
    await screen.findByText('A bill sponsored by the member');
    stub.set({ [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'List is down' } } });
    await again(store);
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getByText('List is down')).toBeInTheDocument();
    expect(screen.getByText('A bill sponsored by the member')).toBeInTheDocument();
  });
});
