import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/render';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { memberDetail, memberDetailSparse, memberEnvelope, sponsoredEnvelope, sponsoredItem, sponsoredItemSparse } from '@congress/test-utils/fixtures/members';
import type { MemberParams } from '@congress/core/routeParams';
import { MemberView } from './MemberView';

let stub: FetchStub;
afterEach(() => stub?.restore());

const props = (over: Partial<MemberParams> = {}): MemberParams => ({ id: 'W000779', tab: 'sponsored', offset: 0, fp: 0, ...over });
const M = '/api/cg/member/W000779';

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

describe('MemberView', () => {
  test('shows the member: title band, facts, terms, sponsored list and fingerprint', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    renderWithStore(<MemberView {...props()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading member…');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ron Wyden' })).toBeInTheDocument();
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
    expect(await screen.findByRole('heading', { name: 'Legislative fingerprint' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Older' })).toBeInTheDocument();
  }, 15_000);

  test('clicking a policy-area tile swaps in that area’s bills, which can be cleared', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<MemberView {...props()} />);
    await screen.findByRole('heading', { name: 'Legislative fingerprint' });
    await screen.findByText('A bill sponsored by the member');
    const treemap = screen.getAllByRole('img').find((e) => e.tagName.toLowerCase() === 'svg' && /policy area/i.test(e.getAttribute('aria-label') || ''))!;
    const tile = treemap.querySelector('[style*="cursor"]')!;
    fireEvent.click(tile);
    // the reader is taken to the list's note
    const note = await screen.findByText(/bills and resolutions on .+ Congress\.$|1 bill or resolution on .+ Congress\.$/);
    expect(note).toHaveFocus();
    const showAll = screen.getByRole('button', { name: 'Show all' });
    showAll.focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(screen.getByRole('tab', { name: /^Sponsored/ })).toHaveFocus();
    // click again to pick, and a second click on the same tile drops the pick
    fireEvent.click(treemap.querySelector('[style*="cursor"]')!);
    expect(await screen.findByRole('button', { name: 'Show all' })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('img').find((e) => /policy area/i.test(e.getAttribute('aria-label') || ''))!.querySelector('[style*="cursor"]')!);
  }, 15_000);

  test('the Congress picker narrows the fingerprint', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    const { navigator } = renderWithStore(<MemberView {...props()} />);
    await screen.findByRole('heading', { name: 'Legislative fingerprint' });
    await user.click(screen.getByRole('button', { name: /Congress/ }));
    const options = await screen.findAllByRole('option');
    await user.click(options[options.length - 1]);
    expect(navigator.push).toHaveBeenCalled();
  }, 15_000);

  test('Show all on the Cosponsored tab goes back to that tab', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<MemberView {...props({ tab: 'cosponsored' })} />);
    await screen.findByRole('heading', { name: 'Legislative fingerprint' });
    fireEvent.click(screen.getAllByRole('img').find((e) => /policy area/i.test(e.getAttribute('aria-label') || ''))!.querySelector('[style*="cursor"]')!);
    await user.click(await screen.findByRole('button', { name: 'Show all' }));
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
    await user.click(screen.getByRole('tab', { name: /Cosponsored/ }));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('tab=cosponsored'), expect.anything());
  });

  test('demo mode replaces the fingerprint with a key notice', async () => {
    stub = stubFetch(routes());
    renderWithStore(<MemberView {...props()} />, { config: { demoKey: true } });
    expect(await screen.findByText(/The legislative fingerprint needs/)).toBeInTheDocument();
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
    expect(screen.queryByRole('heading', { name: 'Legislative fingerprint' })).toBeNull();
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

  test('a chosen Congress scopes the fingerprint and the picker can return to all', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    const { navigator } = renderWithStore(<MemberView {...props({ fp: 119 })} />);
    await screen.findByRole('heading', { name: 'Legislative fingerprint' });
    await user.click(screen.getByRole('button', { name: /Congress/ }));
    await user.click(await screen.findByRole('option', { name: /All congresses/ }));
    expect(navigator.push).toHaveBeenCalled();
  }, 15_000);

  test('one usable Congress shows its name instead of a picker', async () => {
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem()], { pagination: { count: 1 } }) } }));
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByText('119th Congress', { selector: 'span' })).toBeInTheDocument();
  });

  test('sponsored items without a type (amendments) are left out and leave no fingerprint', async () => {
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem({ type: undefined, title: 'Typeless item' })], { pagination: { count: 1 } }) } }));
    renderWithStore(<MemberView {...props()} />);
    await screen.findByRole('heading', { level: 1, name: 'Ron Wyden' });
    await waitFor(() => expect(screen.queryByText(/Loading .* sponsored items…/)).toBeNull());
    expect(screen.queryByText('Typeless item')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Legislative fingerprint' })).toBeNull();
  });

  test('a small member shows the short loading message; a failed fingerprint load shows its error', async () => {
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

  test('picking a tile lists its bills (rows without type or latest action), paged by 100', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 120 }, (_, i) => sponsoredItem({ number: String(i + 1), title: `Tax bill ${i + 1}`, latestAction: undefined }));
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(many, { pagination: { count: 120 } }) } }));
    renderWithStore(<MemberView {...props()} />);
    await screen.findByRole('heading', { name: 'Legislative fingerprint' });
    await screen.findByText('Tax bill 1');
    const treemap = screen.getAllByRole('img').find((e) => /policy area/i.test(e.getAttribute('aria-label') || ''))!;
    fireEvent.click(treemap.querySelector('[style*="cursor"]')!);
    expect(await screen.findByText(/Showing 100 of 120/)).toBeInTheDocument();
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
    await screen.findByRole('heading', { name: 'Legislative fingerprint' });
    fireEvent.click(screen.getAllByRole('img').find((e) => /policy area/i.test(e.getAttribute('aria-label') || ''))!.querySelector('[style*="cursor"]')!);
    await user.click(await screen.findByRole('button', { name: 'Show 100 more' }));
    expect(screen.getByRole('button', { name: 'Show 20 more' })).toHaveFocus();
  }, 30_000);
});
