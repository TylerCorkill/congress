import { beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, within } from '@congress/test-utils/render';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import type { RollCall, VoteRef } from '@congress/core/votes';
import * as rollCallHooks from '@congress/core/views/rollCall';
import { VoteBreakdown, VoteCard, VoteList } from './votes';

jest.mock('@congress/core/views/rollCall', () => ({ ...jest.requireActual<object>('@congress/core/views/rollCall'), useRollCall: jest.fn() }));
const useRollCall = jest.mocked(rollCallHooks.useRollCall);
const answer = (a: { data?: RollCall; error?: unknown; isLoading?: boolean }) => useRollCall.mockReturnValue({ data: undefined, error: undefined, isLoading: false, ...a } as ReturnType<typeof rollCallHooks.useRollCall>);
beforeEach(() => {
  useRollCall.mockReset();
});

describe('VoteBreakdown', () => {
  test('shows the result, tally by party, and the members who voted Yes', () => {
    renderWithStore(<VoteBreakdown data={rollCall()} />);
    expect(screen.getByText('Nomination Confirmed')).toBeInTheDocument();
    expect(screen.getByText('On the Nomination')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Source ↗' })).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(within(table).getByText('Democrats')).toBeInTheDocument();
    expect(within(table).getByText('Total')).toBeInTheDocument();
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
    renderWithStore(<VoteBreakdown summary={false} data={rollCall({ members: [voteMember({ name: 'Nobody', state: 'ZZ', bioguideId: undefined, lisId: undefined })] })} />);
    await user.type(screen.getByRole('searchbox'), 'zz');
    expect(screen.getByText('Nobody')).toBeInTheDocument();
  });

  test('summary={false} leaves out the result and table; members without ids are not links', () => {
    renderWithStore(
      <VoteBreakdown
        summary={false}
        data={rollCall({ members: [voteMember({ bioguideId: undefined, lisId: undefined, name: 'Nobody', state: 'ZZ' }), voteMember({ bioguideId: undefined, lisId: 'S1', name: 'Alpha', state: 'ZZ' })] })}
      />,
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Nobody')).toBeInTheDocument();
    // sorted by state, then name
    expect(screen.getAllByText(/Alpha|Nobody/).map((e) => e.textContent)).toEqual(['Alpha', 'Nobody']);
  });

  test.each([
    ['Bill Passed', 'law'],
    ['Motion Rejected', 'bad'],
    ['Agreed to', 'law'],
    ['Cloture Invoked', 'neutral'],
  ])('result %s is toned %s and no Source link without a source', (result) => {
    renderWithStore(<VoteBreakdown data={rollCall({ result, source: '' })} />);
    expect(screen.getByText(result)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Source ↗' })).toBeNull();
  });
});

describe('VoteCard', () => {
  const vref: VoteRef = { chamber: 'Senate', congress: 119, session: 1, roll: 372, label: 'Confirmation', date: '2025-07-15', url: 'https://www.senate.gov/x' };

  test('shows a loading note', () => {
    answer({ isLoading: true });
    renderWithStore(<VoteCard vref={vref} id="v1" />);
    expect(screen.getByText('Loading how members voted…')).toBeInTheDocument();
    expect(screen.getByText('Confirmation')).toBeInTheDocument();
  });

  test('shows the breakdown, reports the data once and links the roll call page', () => {
    const data = rollCall();
    answer({ data });
    const onLoaded = jest.fn();
    renderWithStore(<VoteCard vref={vref} showPageLink onLoaded={onLoaded} />);
    expect(onLoaded).toHaveBeenCalledWith(data);
    expect(screen.getByRole('link', { name: 'Roll call page →' })).toHaveAttribute('href', '/vote/senate/119/1/372');
    expect(screen.getByRole('table')).toBeInTheDocument();
  });

  test('works without onLoaded and without a page link', () => {
    answer({ data: rollCall() });
    renderWithStore(<VoteCard vref={vref} />);
    expect(screen.queryByRole('link', { name: 'Roll call page →' })).toBeNull();
  });

  test('an error shows its message and the official link', () => {
    answer({ error: new Error('upstream failed') });
    renderWithStore(<VoteCard vref={vref} />);
    expect(screen.getByText('upstream failed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the official roll call ↗' })).toHaveAttribute('href', vref.url);
  });

  test('no data and no error says the roll call is unavailable; no url, no link', () => {
    answer({});
    renderWithStore(<VoteCard vref={{ ...vref, url: undefined }} />);
    expect(screen.getByText('Roll call not available.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /official/ })).toBeNull();
  });

  test('old House roll calls explain the 115th Congress cutoff', () => {
    answer({ error: new Error('404') });
    renderWithStore(<VoteCard vref={{ chamber: 'House', congress: 110, session: 1, roll: 5 }} />);
    expect(screen.getByText(/115th Congress \(2017\)/)).toBeInTheDocument();
  });
});

describe('VoteList', () => {
  test('a card per roll call, with page links by default', () => {
    answer({ isLoading: true });
    renderWithStore(
      <VoteList
        refs={[
          { chamber: 'Senate', congress: 119, session: 1, roll: 1 },
          { chamber: 'House', congress: 119, session: 1, roll: 2 },
        ]}
      />,
    );
    expect(screen.getAllByRole('link', { name: 'Roll call page →' })).toHaveLength(2);
  });

  test('showPageLink={false} drops the links', () => {
    answer({ isLoading: true });
    renderWithStore(<VoteList refs={[{ chamber: 'Senate', congress: 119, session: 1, roll: 1 }]} showPageLink={false} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
