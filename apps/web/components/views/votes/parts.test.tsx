import { describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { render, renderWithStore, screen, within } from '@congress/test-utils/render';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import { partyTotalsOf } from '@congress/core/votes';
import { MemberVotes, PartyTable, ResultPill, RollNav, SeatGrid } from './parts';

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
