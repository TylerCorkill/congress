import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress } from '@congress/core/format';
import type { MembersParams } from '@congress/core/routeParams';
import { MembersView } from './MembersView';

let stub: FetchStub;
afterEach(() => stub?.restore());

const params = (over: Partial<MembersParams> = {}): MembersParams => ({ state: '', chamber: '', party: '', status: '', congress: 119, offset: 0, ...over });
const current = (over = {}) => memberListItem(over);
const former = () => memberListItemHouse();

describe('MembersView', () => {
  test('lists the Congress, marks former members and links each to its page', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([current(), former(), memberListItemSparse()]) } });
    const release = stub.hold();
    renderWithStore(<MembersView {...params({ status: 'all' })} />);
    expect(screen.getByText('Loading members…')).toBeInTheDocument();
    release();
    expect(await screen.findByText('Ron Wyden')).toBeInTheDocument();
    expect(screen.getByText('119th Congress', { selector: 'div' })).toBeInTheDocument();
    expect(screen.getAllByText('3 members').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Ron Wyden/ })).toHaveAttribute('href', '/member/W000779');
    expect(screen.getAllByText('Former member')).toHaveLength(2);
    expect(screen.getByText(/District 19/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Legislative fingerprint' })).toHaveAttribute('href', '/fingerprint/119');
  });

  test('a state is its delegation; At-large when the House member has no district; truncated lists say so', async () => {
    stub = stubFetch({
      '/api/cg/member/OR': {
        body: membersEnvelope([current(), memberListItemHouse({ district: undefined, terms: { item: [{ chamber: 'House of Representatives', startYear: 2021 }] } })], { pagination: { count: 300 } }),
      },
    });
    renderWithStore(<MembersView {...params({ state: 'OR', chamber: 'house', party: 'R', status: 'current' })} />);
    expect(await screen.findByText('Jodey C. Arrington')).toBeInTheDocument();
    expect(screen.getByText(/At-large/)).toBeInTheDocument();
    expect(screen.queryByText('Ron Wyden')).toBeNull();
    expect(screen.getByText(/From the first 2 of 300 Oregon members/)).toBeInTheDocument();
    expect(screen.getByText('Oregon delegation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Oregon’s fingerprint' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Remove filter/ })).toHaveLength(8);
  });

  test('a state we do not know by code falls back to its own text, or nothing', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem({ bioguideId: 'N1', name: 'Nowhere, Nia', state: 'Atlantis' }), memberListItem({ bioguideId: 'N2', name: 'Nostate, Ned', state: undefined })]) } });
    renderWithStore(<MembersView {...params()} />);
    expect(await screen.findByText('Atlantis')).toBeInTheDocument();
    expect(screen.getByText('Ned Nostate')).toBeInTheDocument();
  });

  test('error and empty states', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { status: 500, body: { error: 'down' } } });
    const { unmount } = renderWithStore(<MembersView {...params()} />);
    expect(await screen.findByText(/down|500/)).toBeInTheDocument();
    unmount();
    stub.restore();
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([]) } });
    renderWithStore(<MembersView {...params({ party: 'I' })} />);
    expect(await screen.findByText('No members match these filters.')).toBeInTheDocument();
  });

  test('a party fingerprint and an old Congress without one', async () => {
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([current()]) }, '/api/cg/member/congress/90': { body: membersEnvelope([current()]) } });
    const { unmount } = renderWithStore(<MembersView {...params({ party: 'D' })} />);
    expect(await screen.findByRole('link', { name: /Democrat.* fingerprint/ })).toBeInTheDocument();
    unmount();
    renderWithStore(<MembersView {...params({ congress: 90 })} />);
    await screen.findByText('Ron Wyden');
    expect(screen.queryByRole('link', { name: /ingerprint/ })).toBeNull();
  });

  test('choosing filters navigates and keeps the rest', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([current()]) } });
    const { navigator } = renderWithStore(<MembersView {...params()} />);
    await screen.findByText('Ron Wyden');
    await user.click(screen.getByRole('radio', { name: 'Senate' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?chamber=senate', { scroll: false });
    await user.click(screen.getByRole('radio', { name: 'Rep.' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?party=R', { scroll: false });
    await user.click(screen.getByRole('radio', { name: 'Former' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?current=false', { scroll: false });
    await user.click(screen.getByRole('radio', { name: 'Both' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/members', { scroll: false });
    await user.click(screen.getAllByRole('radio', { name: /^All$/ })[1]);
    expect(navigator.push).toHaveBeenCalled();
  });

  test('choosing a state goes to its delegation', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([current()]) } });
    const { navigator } = renderWithStore(<MembersView {...params()} />);
    await screen.findByText('Ron Wyden');
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'Oregon' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?state=OR', { scroll: false });
  });

  test('the Bioguide form opens the typed member, upper-cased, and ignores an empty box', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope([current()]) } });
    const { navigator } = renderWithStore(<MembersView {...params()} />);
    await screen.findByText('Ron Wyden');
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(navigator.push).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Go to Bioguide ID'), ' p000197 ');
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(navigator.push).toHaveBeenCalledWith('/member/P000197');
  });

  test('pages past the first 50 members', async () => {
    const many = Array.from({ length: 60 }, (_, i) => current({ bioguideId: `M${String(i).padStart(6, '0')}`, name: `Member${String(i).padStart(2, '0')}, Test` }));
    stub = stubFetch({ '/api/cg/member/congress/119': { body: membersEnvelope(many) } });
    renderWithStore(<MembersView {...params({ offset: 50 })} />);
    expect(await screen.findByText('Test Member59')).toBeInTheDocument();
    expect(screen.queryByText('Test Member00')).toBeNull();
  });
});

// The Congress picker's options are named "119th (2025–2027)".
const congressOption = (c: number) => screen.getByRole('option', { name: new RegExp(`^${c}(st|nd|rd|th) `) });

describe('MembersView: the Congress picker', () => {
  test('is first in the filter panel', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    stub = stubFetch({ [`/api/cg/member/congress/${now}`]: { body: membersEnvelope([]) } });
    const { navigator } = renderWithStore(<MembersView {...params({ congress: now })} />);
    const picker = within(screen.getByRole('complementary', { name: 'Filters' })).getAllByRole('button')[0];
    expect(picker).toHaveAccessibleName(/Congress$/);
    await user.click(picker);
    await user.click(congressOption(now - 1));
    expect(navigator.push).toHaveBeenCalledWith(`/?congress=${now - 1}`, { scroll: false });
  });
});
