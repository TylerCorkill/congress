import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress, ordinal, STATES } from '@congress/core/format';
import type { MembersParams } from '@congress/core/routeParams';
import { MembersView } from './MembersView';

let stub: FetchStub;
afterEach(() => stub?.restore());

const NOW = currentCongress();
const PATH = `/api/cg/member/congress/${NOW}`;
const params = (over: Partial<MembersParams> = {}): MembersParams => ({ state: '', chamber: '', party: '', status: '', q: '', congress: NOW, offset: 0, ...over });
const current = (over = {}) => memberListItem(over);
const senate = { item: [{ chamber: 'Senate', startYear: 2025 }] };
const house = { item: [{ chamber: 'House of Representatives', startYear: 2025 }] };
const serve = (members: unknown[], path = PATH) => (stub = stubFetch({ [path]: { body: membersEnvelope(members as never[]) } }));
const row = (name: string) => screen.getByRole('link', { name }).closest('li')!;
const count = () => screen.getByRole('status');
const loaded = () => waitFor(() => expect(screen.queryAllByText('Loading members…')).toHaveLength(0));

describe('MembersView', () => {
  test('lists every name as a link, with party, state and seat in words', async () => {
    serve([
      current({ terms: senate }),
      current({ bioguideId: 'A1', name: 'Adams, Alma', partyName: 'Democratic', state: 'North Carolina', district: 12, terms: house }),
      current({ bioguideId: 'B1', name: 'Begich, Nick', partyName: 'Republican', state: 'Alaska', terms: house }),
      current({ bioguideId: 'N1', name: 'Norton, Eleanor', state: 'District of Columbia', terms: house }),
      current({ bioguideId: 'H1', name: 'Hernandez, Pablo', state: 'Puerto Rico', terms: house }),
    ]);
    renderWithStore(<MembersView {...params()} />);
    await loaded();
    expect(screen.getByRole('link', { name: 'Ron Wyden' })).toHaveAttribute('href', '/member/W000779');
    expect(row('Ron Wyden')).toHaveTextContent('Ron Wyden (D-OR)Senator');
    expect(row('Alma Adams')).toHaveTextContent('(D-NC)Representative, district 12');
    expect(row('Nick Begich')).toHaveTextContent(/\(R-AK\)Representative$/);
    expect(row('Eleanor Norton')).toHaveTextContent('Delegate');
    expect(row('Pablo Hernandez')).toHaveTextContent('Resident Commissioner');
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText(`The 5 people serving in the ${ordinal(NOW)} Congress.`)).toBeInTheDocument();
    expect(count()).toHaveTextContent('Showing 1 to 5 of 5 members');
    expect(screen.getByRole('link', { name: 'Legislative fingerprint' })).toHaveAttribute('href', `/fingerprint/${NOW}`);
  });

  test('loading: the map without counts, placeholder rows and no party frame', async () => {
    serve([current()]);
    const release = stub.hold();
    renderWithStore(<MembersView {...params()} />);
    // said once: by the count line, not by the rows' own label
    expect(screen.getAllByRole('status').filter((e) => e.textContent === 'Loading members…')).toHaveLength(1);
    expect(screen.getAllByText('Loading members…')).toHaveLength(2);
    expect(screen.getByRole('list', { name: 'Members by state' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'By party' })).toBeNull();
    expect(screen.queryByText(/people|one person/)).toBeNull();
    release();
    expect(await screen.findByRole('heading', { name: 'By party' })).toBeInTheDocument();
  });

  test('former members say so; a state follows the chosen Congress and titles its fingerprint', async () => {
    serve([current(), memberListItemHouse({ state: 'Oregon' })]);
    renderWithStore(<MembersView {...params({ state: 'OR', status: 'all' })} />);
    await loaded();
    expect(row('Jodey C. Arrington')).toHaveTextContent('Former member');
    expect(screen.getByText(`The 2 people who have served from Oregon in the ${ordinal(NOW)} Congress, including those who left early.`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Oregon’s fingerprint' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Remove filter Oregon' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear' })).toHaveAttribute('href', '/members');
  });

  test('former members only, and current members of a past Congress', async () => {
    serve([current(), memberListItemHouse()]);
    const { unmount } = renderWithStore(<MembersView {...params({ status: 'former' })} />);
    expect(await screen.findByText(`The one person who served in the ${ordinal(NOW)} Congress and has since left.`)).toBeInTheDocument();
    unmount();
    stub.restore();
    serve([current()], `/api/cg/member/congress/${NOW - 1}`);
    renderWithStore(<MembersView {...params({ status: 'current', congress: NOW - 1 })} />);
    expect(await screen.findByText(`The one person from the ${ordinal(NOW - 1)} Congress who is still serving.`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More filters, 2 on' })).toBeInTheDocument();
  });

  test('no results: the words, and no party frame, intro or pager', async () => {
    serve([current()]);
    renderWithStore(<MembersView {...params({ party: 'I' })} />);
    await loaded();
    expect(count()).toHaveTextContent('No members match. Try a last name or a state.');
    expect(screen.queryByRole('heading', { name: 'By party' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
    expect(screen.getByRole('link', { name: /Independent.* fingerprint/ })).toBeInTheDocument();
  });

  test('one error covers the map and the list, and "Try again" reloads', async () => {
    const user = userEvent.setup();
    stub = stubFetch({ [PATH]: { status: 500, body: { error: 'down' } } });
    renderWithStore(<MembersView {...params()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/down|500/);
    expect(screen.queryByRole('list', { name: 'Members by state' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'By party' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('');
    const before = stub.calls.length;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });

  test('no fingerprint before the first Congress that has one', async () => {
    serve([current()], '/api/cg/member/congress/90');
    renderWithStore(<MembersView {...params({ congress: 90 })} />);
    await loaded();
    expect(screen.queryByRole('link', { name: /ingerprint/ })).toBeNull();
  });

  test('filters navigate and keep the scroll position', async () => {
    const user = userEvent.setup();
    serve([current()]);
    const { navigator } = renderWithStore(<MembersView {...params()} />);
    await loaded();
    const radio = (group: string, name: string) => within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name });
    await user.click(radio('Chamber', 'Senate'));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?chamber=senate', { scroll: false });
    await user.click(radio('Party', 'Republicans'));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?party=R', { scroll: false });
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    await user.click(radio('Current or former', 'Former'));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?current=false', { scroll: false });
    await user.click(screen.getByRole('button', { name: /Congress$/ }));
    await user.click(screen.getByRole('option', { name: new RegExp(`^${NOW - 1}(st|nd|rd|th) `) }));
    expect(navigator.push).toHaveBeenLastCalledWith(`/?congress=${NOW - 1}`, { scroll: false });
  });

  test('typing a name replaces the address', async () => {
    const user = userEvent.setup();
    serve([current()]);
    const { navigator } = renderWithStore(<MembersView {...params()} />);
    await loaded();
    await user.type(screen.getByRole('searchbox', { name: 'Name or state' }), 'wyd');
    await waitFor(() => expect(navigator.replace).toHaveBeenLastCalledWith('/members?q=wyd', { scroll: false }));
  });

  test('a map tile and the state field give the same address, D.C. and the territories included', async () => {
    const user = userEvent.setup();
    serve([current()]);
    const { navigator } = renderWithStore(<MembersView {...params()} />);
    await loaded();
    const map = within(screen.getByRole('list', { name: 'Members by state' }));
    const codes = ['OR', 'DC', 'AS', 'GU', 'MP', 'PR', 'VI'];
    for (const code of codes) expect(map.getByRole('link', { name: new RegExp(`^${code}\\b`) })).toHaveAttribute('href', `/members?state=${code}`);
    for (const code of codes) {
      await user.click(screen.getByRole('combobox', { name: 'State' }));
      await user.click(await screen.findByRole('option', { name: STATES[code] }));
      expect(navigator.push).toHaveBeenLastCalledWith(`/members?state=${code}`, { scroll: false });
    }
  });

  test('the keyboard skips from the map to the list', async () => {
    const user = userEvent.setup();
    serve([current()]);
    renderWithStore(<MembersView {...params()} />);
    await loaded();
    const skip = screen.getByRole('link', { name: 'Skip the map' });
    expect(skip).toHaveAttribute('href', '#every-member');
    while (document.activeElement !== skip) await user.tab();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('heading', { name: 'Every member' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('searchbox', { name: 'Name or state' })).toHaveFocus();
  });

  test('the Bioguide form opens the typed member, upper-cased, and ignores an empty box', async () => {
    const user = userEvent.setup();
    serve([current()]);
    const { navigator } = renderWithStore(<MembersView {...params()} />);
    await loaded();
    await user.click(screen.getByRole('button', { name: 'More filters' }));
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(navigator.push).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Go to Bioguide ID'), ' p000197 ');
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(navigator.push).toHaveBeenCalledWith('/member/P000197');
  });

  test('pages by 50', async () => {
    serve(Array.from({ length: 60 }, (_, i) => current({ bioguideId: `M${String(i).padStart(6, '0')}`, name: `Member${String(i).padStart(2, '0')}, Test` })));
    renderWithStore(<MembersView {...params({ offset: 50 })} />);
    expect(await screen.findByRole('link', { name: 'Test Member59' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Test Member00' })).toBeNull();
    expect(count()).toHaveTextContent('Showing 51 to 60 of 60 members');
    expect(screen.getByRole('link', { name: 'Previous page' })).toHaveAttribute('href', '/members');
  });

  test('members with little on record still list', async () => {
    serve([memberListItemSparse(), current({ bioguideId: undefined, name: 'Nostate, Ned', state: undefined })]);
    renderWithStore(<MembersView {...params({ status: 'all' })} />);
    await loaded();
    expect(screen.getByText('Ned Nostate')).toBeInTheDocument();
  });
});
