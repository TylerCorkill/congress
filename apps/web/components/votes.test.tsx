import { describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen } from '@congress/test-utils/render';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import { VoteBreakdown } from './votes';

describe('VoteBreakdown', () => {
  test('lists the members who voted Yes, with no party table of its own', () => {
    renderWithStore(<VoteBreakdown data={rollCall()} />);
    expect(screen.queryByRole('table')).toBeNull();
    // Yes is the default filter: Wyden and Cornyn
    expect(screen.getByRole('link', { name: /Wyden/ })).toHaveAttribute('href', '/member/W000779');
    expect(screen.queryByText('Paul')).toBeNull();
  });

  test('filters by vote and by a search of name or state', async () => {
    const user = userEvent.setup();
    renderWithStore(<VoteBreakdown data={rollCall()} />);
    await user.click(screen.getByRole('radio', { name: /^No \(1\)/ }));
    expect(screen.getByText('Paul')).toBeInTheDocument();
    expect(screen.queryByText('Wyden')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /^Yes/ }));
    await user.type(screen.getByRole('searchbox', { name: 'Find a member or state' }), 'texas');
    expect(screen.getByText('Cornyn')).toBeInTheDocument();
    expect(screen.queryByText('Wyden')).toBeNull();
    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('No members.')).toBeInTheDocument();
  });

  test('searching still matches a member whose state code is unknown', async () => {
    const user = userEvent.setup();
    renderWithStore(<VoteBreakdown data={rollCall({ members: [voteMember({ name: 'Nobody', state: 'ZZ', bioguideId: undefined, lisId: undefined })] })} />);
    await user.type(screen.getByRole('searchbox'), 'zz');
    expect(screen.getByText('Nobody')).toBeInTheDocument();
  });

  test('members without ids are not links, sorted by state then name', () => {
    renderWithStore(
      <VoteBreakdown
        data={rollCall({ members: [voteMember({ bioguideId: undefined, lisId: undefined, name: 'Nobody', state: 'ZZ' }), voteMember({ bioguideId: undefined, lisId: 'S1', name: 'Alpha', state: 'ZZ' })] })}
      />,
    );
    expect(screen.queryByRole('link', { name: /Nobody|Alpha/ })).toBeNull();
    expect(screen.getByText('Nobody')).toBeInTheDocument();
    // sorted by state, then name
    expect(screen.getAllByText(/Alpha|Nobody/).map((e) => e.textContent)).toEqual(['Alpha', 'Nobody']);
  });
});
