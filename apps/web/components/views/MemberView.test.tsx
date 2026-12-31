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
  test('shows the member: header, terms, sponsored list and fingerprint', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    renderWithStore(<MemberView {...props()} />);
    expect(screen.getByText('Loading member…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'Ron Wyden' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Official website ↗' })).toHaveAttribute('href', 'https://www.wyden.senate.gov');
    expect(screen.getByRole('link', { name: '(202) 224-5244' })).toHaveAttribute('href', 'tel:2022245244');
    expect(screen.getByText('221 Dirksen Senate Office Building')).toBeInTheDocument();
    expect(screen.getByText(/the Senate since/)).toBeInTheDocument();
    expect(screen.getByText('Terms')).toBeInTheDocument();
    expect(screen.getByText(/–present/)).toBeInTheDocument();
    expect(screen.getByText(/District 3/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/member/W000779');
    expect(screen.getByRole('tab', { name: /Sponsored/ })).toHaveAttribute('aria-selected', 'true');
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
    await user.click(await screen.findByRole('button', { name: 'Show all' }));
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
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
    expect(await row('A health bill')).toHaveTextContent('Mar 1, 2025 · It became law.');
    expect(await row('A health bill')).not.toHaveTextContent('Public Law');
    rerender(<MemberView {...props({ tab: 'cosponsored' })} />);
    expect(await row('Cosponsored bill')).toHaveTextContent('Feb 1, 2025 · The Senate sent it to the Committee on Finance.');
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

  test('a member with no photo or sponsored bills: initials avatar, empty list', async () => {
    stub = stubFetch({
      '/api/cg/member/X000001': { body: memberEnvelope(memberDetailSparse()) },
      '/api/cg/member/X000001/sponsored-legislation': { body: sponsoredEnvelope([], { pagination: { count: 0 } }) },
    });
    renderWithStore(<MemberView {...props({ id: 'X000001' })} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Jane Doe' })).toBeInTheDocument();
    expect(await screen.findByText('No legislation.')).toBeInTheDocument();
    expect(screen.queryByText('Terms')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Legislative fingerprint' })).toBeNull();
  });

  test('a House member: district, at-large and a former member', async () => {
    stub = stubFetch({
      '/api/cg/member/A000375': {
        body: memberEnvelope(
          memberDetail({
            bioguideId: 'A000375',
            directOrderName: 'Jodey Arrington',
            currentMember: false,
            depiction: undefined,
            officialWebsiteUrl: undefined,
            addressInformation: undefined,
            sponsoredLegislation: { count: 0 },
            terms: [
              { chamber: 'House of Representatives', congress: 115, startYear: 2017, endYear: 2019, district: 19, stateCode: 'TX' },
              { chamber: 'House of Representatives', congress: 116, startYear: 2019, endYear: 2025, district: 0, stateCode: 'TX' },
            ],
          }),
        ),
      },
      '/api/cg/member/A000375/sponsored-legislation': { body: sponsoredEnvelope([], { pagination: { count: 0 } }) },
    });
    renderWithStore(<MemberView {...props({ id: 'A000375' })} />);
    expect(await screen.findByText(/Served in the House since/)).toBeInTheDocument();
    expect(screen.getAllByText(/At-large/).length).toBeGreaterThan(0);
  });

  test('a failed member shows the error under the breadcrumbs', async () => {
    stub = stubFetch({ [M]: { status: 404, body: { error: 'Member not found' } } });
    renderWithStore(<MemberView {...props()} />);
    expect(await screen.findByText(/not found|404/i)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  });

  test('a failed list shows the error in the tab', async () => {
    stub = stubFetch(routes({ [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'list down' } } }));
    renderWithStore(<MemberView {...props()} />);
    await waitFor(() => expect(screen.getAllByText(/list down|500/).length).toBeGreaterThan(0));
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
  }, 15_000);

  test('terms: consecutive terms merge across Congresses; terms without a Congress or district', async () => {
    stub = stubFetch({
      '/api/cg/member/A000375': {
        body: memberEnvelope(
          memberDetail({
            bioguideId: 'A000375',
            directOrderName: 'Jodey Arrington',
            terms: [
              { chamber: 'House of Representatives', congress: 116, startYear: 2019, endYear: 2021, stateCode: 'TX', district: 19 },
              { chamber: 'House of Representatives', congress: 117, startYear: 2021, endYear: 2023, stateCode: 'TX', district: 19 },
              { chamber: 'House of Representatives', startYear: 2023, endYear: 2025, stateCode: 'TX', district: 19 },
            ],
            sponsoredLegislation: { count: 0 },
          }),
        ),
      },
      '/api/cg/member/A000375/sponsored-legislation': { body: sponsoredEnvelope([], { pagination: { count: 0 } }) },
    });
    renderWithStore(<MemberView {...props({ id: 'A000375' })} />);
    expect(await screen.findByText(/116th–117th Congress/)).toBeInTheDocument();
    expect(screen.getAllByText(/District 19/).length).toBeGreaterThan(0);
  });
});
