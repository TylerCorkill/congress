import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, render, renderWithStore, screen, within } from '@congress/test-utils/render';
import { renderToString } from 'react-dom/server';
import { houseVote355Members, rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import { crossedSet, partyTotalsOf, type VoteMember } from '@congress/core/votes';
import { MemberVoteList, MemberVotes, PartyTable, ResultPill, RollNav, SeatGrid } from './parts';

const members = [
  voteMember(),
  voteMember({ name: 'Cornyn', party: 'R', state: 'TX', vote: 'Yes', lisId: 'S287', bioguideId: 'C001056' }),
  voteMember({ name: 'Murkowski', party: 'R', state: 'AK', vote: 'No', lisId: 'S1', bioguideId: undefined }),
  voteMember({ name: 'Sanders', party: 'I', state: 'VT', vote: 'Present', lisId: 'S313', bioguideId: 'S000033' }),
  voteMember({ name: 'Warren', party: 'D', state: 'MA', vote: 'Not Voting', lisId: 'S366', bioguideId: undefined }),
  voteMember({ name: 'NoIds', party: 'D', state: 'ZZ', vote: 'No', lisId: undefined, bioguideId: undefined }),
];

describe('ResultPill', () => {
  test.each([
    ['Rejected', false, 'rejected'],
    ['Agreed to', false, 'agreed'],
    ['Agreed to', true, 'agreed'],
    ['Cloture Pending', false, 'pending'],
  ])('%s (strong=%s)', (result, strong) => {
    render(<ResultPill result={result} strong={strong} />);
    expect(screen.getByText(result)).toBeInTheDocument();
  });
});

describe('PartyTable', () => {
  test('has a Present column only when someone is present', () => {
    const { rerender } = render(<PartyTable rows={partyTotalsOf(members)} />);
    const table = screen.getByRole('table', { name: 'Votes by party' });
    expect(within(table).getByText('Present')).toBeInTheDocument();
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 3);
    rerender(<PartyTable rows={partyTotalsOf([members[0], members[1]])} />);
    expect(screen.queryByText('Present')).toBeNull();
  });
});

describe('RollNav', () => {
  test('previous only after the first roll, next only before the last', () => {
    const href = (r: number) => `/vote/${r}`;
    const { rerender } = render(<RollNav roll={5} last={9} href={href} />);
    expect(screen.getByRole('link', { name: 'Previous roll call, vote 4' })).toHaveAttribute('href', '/vote/4');
    expect(screen.getByRole('link', { name: 'Next roll call, vote 6' })).toHaveAttribute('href', '/vote/6');
    rerender(<RollNav roll={1} last={1} href={href} />);
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<RollNav roll={1} href={href} />);
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});

describe('SeatGrid', () => {
  test('one dot per member, described for assistive tech', () => {
    const { container } = render(<SeatGrid members={members} />);
    expect(container.querySelectorAll('[role=img] > span')).toHaveLength(members.length);
    expect(screen.getByRole('img')).toHaveAccessibleName(/6 seats.*Democrats: 0 yea|6 seats/);
  });
});

describe('MemberVotes', () => {
  const data = rollCall({ members });

  test('lists everyone by state with links where the Bioguide ID is known', () => {
    renderWithStore(<MemberVotes data={data} title="How senators voted" note="a note" />);
    expect(screen.getByRole('heading', { name: 'How senators voted' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wyden' })).toHaveAttribute('href', '/member/W000779');
    expect(screen.getByText('Murkowski').closest('a')).toBeNull();
    expect(screen.getByText('a note')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'All (6)' })).toBeChecked();
  });

  test('filters to Yea, Nay and members who crossed their party', async () => {
    const user = userEvent.setup();
    renderWithStore(<MemberVotes data={data} title="T" />);
    await user.click(screen.getByRole('radio', { name: /^Nay/ }));
    expect(screen.getByText('Murkowski')).toBeInTheDocument();
    expect(screen.queryByText('Wyden')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /^Yea/ }));
    expect(screen.getByText('Wyden')).toBeInTheDocument();
  });

  test('"Crossed party" shows members who voted against their party majority', async () => {
    const user = userEvent.setup();
    const rs = [
      voteMember({ name: 'Cornyn', party: 'R', state: 'TX', vote: 'Yes' }),
      voteMember({ name: 'Cruz', party: 'R', state: 'TX', vote: 'Yes', lisId: 'S2' }),
      voteMember({ name: 'Paul', party: 'R', state: 'KY', vote: 'No', lisId: 'S3' }),
    ];
    renderWithStore(<MemberVotes data={rollCall({ members: rs })} title="T" />);
    await user.click(screen.getByRole('radio', { name: /^Crossed party \(1\)/ }));
    expect(screen.getByText('Paul')).toBeInTheDocument();
    expect(screen.queryByText('Cornyn')).toBeNull();
  });

  test('an empty filter says no members match', async () => {
    const user = userEvent.setup();
    renderWithStore(<MemberVotes data={rollCall({ members: [voteMember()] })} title="T" />);
    await user.click(screen.getByRole('radio', { name: /^Nay/ }));
    expect(screen.getByText('No members match.')).toBeInTheDocument();
  });

  test('groups by party and by vote', async () => {
    const user = userEvent.setup();
    renderWithStore(<MemberVotes data={data} title="T" />);
    await user.click(screen.getByRole('button', { name: /Group by/ }));
    await user.click(await screen.findByRole('option', { name: 'Group by party' }));
    expect(screen.getByRole('region', { name: 'Democrats' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Republicans' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Group by/ }));
    await user.click(await screen.findByRole('option', { name: 'Group by vote' }));
    expect(screen.getByRole('region', { name: 'Yea' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Not voting' })).toBeInTheDocument();
  });
});

describe('MemberVoteList', () => {
  const original = window.matchMedia;
  afterEach(() => {
    window.matchMedia = original;
  });

  // A window of the given width (px) that can be resized.
  const atWidth = (width: number) => {
    let current = width;
    const listeners = new Set<() => void>();
    window.matchMedia = (query: string) =>
      ({
        get matches() {
          return current >= parseFloat(query.match(/[\d.]+/)![0]) * 16;
        },
        addEventListener: (_: string, f: () => void) => listeners.add(f),
        removeEventListener: (_: string, f: () => void) => listeners.delete(f),
      }) as unknown as MediaQueryList;
    return {
      listeners,
      resize: (w: number) =>
        act(() => {
          current = w;
          listeners.forEach((f) => f());
        }),
    };
  };

  const show = (members: VoteMember[], note?: string) => render(<MemberVoteList members={members} note={note} />);
  const rows = () => screen.queryAllByRole('listitem');
  const names = () => rows().map((r) => r.querySelector('[data-name]')!.textContent);
  const status = () => screen.getByRole('status');
  const search = () => screen.getByRole('searchbox', { name: 'Name or state' });
  const radio = (name: string | RegExp) => screen.getByRole('radio', { name });
  const groupBy = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
    await user.click(screen.getByRole('button', { name: /Group by/ }));
    await user.click(await screen.findByRole('option', { name: label }));
  };

  const small = [
    voteMember({ name: 'Nanette Barragán', lastName: 'Barragán', state: 'CA', bioguideId: 'B001300' }),
    voteMember({ name: 'John Cornyn', lastName: 'Cornyn', party: 'R', state: 'TX', bioguideId: 'C001056' }),
    voteMember({ name: 'Ted Cruz', lastName: 'Cruz', party: 'R', state: 'TX', bioguideId: 'C001098' }),
    voteMember({ name: 'Rand Paul', lastName: 'Paul', party: 'R', state: 'KY', vote: 'No', bioguideId: undefined }),
    voteMember({ name: 'Bernie Sanders', lastName: 'Sanders', party: 'I', state: 'VT', vote: 'Present', bioguideId: 'S000033' }),
    voteMember({ name: 'No Ids', lastName: 'Zed', state: 'MA', vote: 'Not Voting', bioguideId: undefined, lisId: undefined }),
  ];

  test('lists everyone by last name with links where the Bioguide ID is known', () => {
    const { container } = show(small, 'a note');
    expect(names()).toEqual(['Nanette Barragán', 'John Cornyn', 'Ted Cruz', 'Rand Paul', 'Bernie Sanders', 'No Ids']);
    expect(screen.getByRole('link', { name: 'John Cornyn' })).toHaveAttribute('href', '/member/C001056');
    expect(screen.queryByRole('link', { name: 'Rand Paul' })).toBeNull();
    expect(rows()[1]).toHaveTextContent('John Cornyn(R-TX)Yes');
    expect(rows()[5]).toHaveTextContent('(D-MA)Not voting');
    expect(screen.queryByRole('heading')).toBeNull();
    expect(status()).toHaveTextContent('Showing 6 of 6 members');
    expect(screen.getByText('a note')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
    expect(container.querySelector('[aria-live="off"]')).toContainElement(rows()[0]);
    expect(screen.getByRole('list')).toHaveClass('columns-1', 'tablet:columns-2', 'desktop:columns-3');
  });

  test('controls have names, roles, 44px heights and work by keyboard', async () => {
    const user = userEvent.setup();
    show(small);
    expect(screen.getByRole('radiogroup', { name: 'Vote' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')!.textContent)).toEqual([
      'All 6',
      'Yes, 3',
      'No, 1',
      'Not voting, 1',
      'Present, 1',
      'Crossed party, 1',
    ]);
    expect(search()).toHaveClass('min-h-12');
    expect(radio('All 6').closest('label')).toHaveClass('min-h-12');
    expect(screen.getByRole('button', { name: /Group by/ })).toHaveClass('min-h-12');
    expect(screen.getByRole('link', { name: 'John Cornyn' })).toHaveClass('min-h-11');
    await user.tab();
    expect(search()).toHaveFocus();
    await user.tab();
    expect(radio('All 6')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(radio('Yes, 3')).toBeChecked();
    await user.tab();
    expect(screen.getByRole('button', { name: /Group by/ })).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('region', { name: 'California' })).toBeInTheDocument();
  });

  test('each vote choice', async () => {
    const user = userEvent.setup();
    show(small);
    for (const [choice, expected] of [
      ['Yes, 3', ['Nanette Barragán', 'John Cornyn', 'Ted Cruz']],
      ['No, 1', ['Rand Paul']],
      ['Not voting, 1', ['No Ids']],
      ['Present, 1', ['Bernie Sanders']],
    ] as const) {
      await user.click(radio(choice));
      expect(names()).toEqual(expected);
    }
    expect(status()).toHaveTextContent('1 member matches');
    await user.click(radio(/^All/));
    expect(names()).toHaveLength(6);
  });

  test('"Crossed party" is crossedSet', async () => {
    const user = userEvent.setup();
    const members = [...small, voteMember({ name: 'Lisa Murkowski', lastName: 'Murkowski', party: 'R', state: 'AK', vote: 'Yes' })];
    show(members);
    await user.click(radio('Crossed party, 1'));
    expect(names()).toEqual([...crossedSet(members)].map((m) => m.name));
  });

  test('a state and its code find the same members; accents are ignored; no match says what to do', async () => {
    const user = userEvent.setup();
    show(small);
    await user.type(search(), 'Texas');
    const texas = names();
    expect(status()).toHaveTextContent('2 members match');
    await user.clear(search());
    await user.type(search(), 'TX');
    expect(names()).toEqual(texas);
    await user.clear(search());
    await user.type(search(), 'Barragan');
    expect(names()).toEqual(['Nanette Barragán']);
    await user.type(search(), 'zzz');
    expect(rows()).toHaveLength(0);
    expect(status()).toHaveTextContent('No members match. Try a last name or a state.');
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  test('grouping by state, party and vote', async () => {
    const user = userEvent.setup();
    show(small);
    const headings = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    await groupBy(user, 'State');
    expect(headings()).toEqual(['California, 1', 'Kentucky, 1', 'Massachusetts, 1', 'Texas, 2', 'Vermont, 1']);
    await groupBy(user, 'Party');
    expect(headings()).toEqual(['Republicans, 3', 'Democrats, 2', 'Independents, 1']);
    await groupBy(user, 'Vote');
    expect(headings()).toEqual(['Yes, 3', 'No, 1', 'Present, 1', 'Not voting, 1']);
    await groupBy(user, 'None');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  test.each([
    [1360, 60],
    [1100, 60],
    [820, 40],
    [700, 40],
    [390, 20],
  ])('at %ipx the first %i show', (width, first) => {
    atWidth(width);
    show(houseVote355Members());
    expect(rows()).toHaveLength(first);
    expect(status()).toHaveTextContent(`Showing ${first} of 431 members`);
    expect(screen.getByRole('button', { name: 'Show all 431' })).toHaveClass('min-h-11');
    expect(radio('All 431')).toBeChecked();
    for (const label of ['Yes, 376', 'No, 43', 'Not voting, 12']) expect(radio(label)).toBeInTheDocument();
  });

  test('follows the window as it is resized, and stops listening', () => {
    const media = atWidth(1360);
    const { unmount } = show(houseVote355Members());
    media.resize(390);
    expect(rows()).toHaveLength(20);
    unmount();
    expect(media.listeners.size).toBe(0);
  });

  test('"Show all" shows everyone and moves focus to the first new name', async () => {
    atWidth(390);
    const user = userEvent.setup();
    show(houseVote355Members());
    act(() => screen.getByRole('button', { name: 'Show all 431' }).focus());
    await user.keyboard('{Enter}');
    expect(rows()).toHaveLength(431);
    expect(rows()[20].querySelector('a')).toHaveFocus();
    expect(status()).toHaveTextContent('Showing 431 of 431 members');
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
  });

  test('focus reaches a name with no link', async () => {
    atWidth(390);
    const user = userEvent.setup();
    show(houseVote355Members().map((m) => ({ ...m, bioguideId: undefined })));
    await user.click(screen.getByRole('button', { name: 'Show all 431' }));
    expect(rows()[20].querySelector('[data-name]')).toHaveFocus();
  });

  test('a search, choice or grouping covers everyone and goes back to the first rows', async () => {
    atWidth(390);
    const user = userEvent.setup();
    show(houseVote355Members());
    const showAll = () => user.click(screen.getByRole('button', { name: /Show all/ }));
    await showAll();
    await user.click(radio('Yes, 376'));
    expect(rows()).toHaveLength(20);
    expect(status()).toHaveTextContent('Showing 20 of 376 members who match');
    await showAll();
    await user.type(search(), 'texas');
    expect(rows()).toHaveLength(20);
    await showAll();
    await groupBy(user, 'Party');
    expect(rows()).toHaveLength(20);
    // The limit runs across the groups; a heading counts its whole group.
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 3 }).textContent).toMatch(/^Democrats, 1\d\d$/);
    // A search reaches members past the first rows.
    await user.clear(search());
    await user.type(search(), 'R2-005');
    await user.click(radio(/^All/));
    expect(names()).toEqual(['Pat R2-005']);
  });

  test('a vote for candidates shows names and has no vote choice', async () => {
    const user = userEvent.setup();
    const cast = (name: string, c: string) => voteMember({ name, lastName: name, vote: 'Not Voting', cast: c, bioguideId: name });
    show([cast('Adams', 'Jeffries'), cast('Bacon', 'Johnson'), cast('Baird', 'Johnson')]);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByText(/Crossed party/)).toBeNull();
    expect(rows()[0]).toHaveTextContent('Jeffries');
    await groupBy(user, 'Vote');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Johnson, 2', 'Jeffries, 1']);
  });

  test('renders on a server, where there is no window width', () => {
    const html = renderToString(<MemberVoteList members={small} />);
    expect(html).toContain('Name or state');
  });
});
