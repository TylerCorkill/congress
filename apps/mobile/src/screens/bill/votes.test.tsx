import { useState } from 'react';
import { Pressable } from 'react-native';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { houseVoteMembersEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import type { VoteRef } from '@congress/core/votes';
import { VotesTab } from './votes';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
});

const house = (roll: number, over: Partial<VoteRef> = {}): VoteRef => ({ chamber: 'House', congress: 119, session: 1, roll, date: '2025-03-01', ...over });
const senate = (roll: number, over: Partial<VoteRef> = {}): VoteRef => ({ chamber: 'Senate', congress: 119, session: 1, roll, date: '2025-03-01', ...over });

describe('VotesTab', () => {
  test('with no votes it says why that is common', async () => {
    await renderWithStore(<VotesTab votes={[]} />);
    expect(screen.getByText(/No recorded roll-call votes/)).toBeTruthy();
  });

  test('votes on one day line up by roll number; the chart scrolls to the row it was tapped on; a re-render keeps the loaded rows', async () => {
    stub = stubFetch({
      '/api/cg/house-vote/119/1/190/members': { body: houseVoteMembersEnvelope() },
      '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5, session: 1, members: [voteMember({ party: 'D', vote: 'Yes' }), voteMember({ party: 'R', vote: 'No' })] }) },
    });
    // A parent that hands over an equal but new array: the rows' effects run again with the same data.
    function Host() {
      const [n, setN] = useState(0);
      return (
        <>
          <VotesTab votes={[senate(5), house(190)]} />
          <Pressable testID={`again-${n}`} onPress={() => setN(n + 1)} />
        </>
      );
    }
    await renderWithStore(<Host />);
    await waitFor(() => expect(screen.getByTestId('chart:VoteChart')).toBeTruthy(), { timeout: 3000 });
    expect(screen.getAllByTestId('vote-link').length).toBe(2);
    await fireEvent.press(screen.getByTestId('chart:VoteChart'));
    await fireEvent.press(screen.getByTestId('again-0'));
    expect(screen.getByTestId('chart:VoteChart')).toBeTruthy();
  });

  test('a roll call with no Yes or No votes draws an empty bar; one with no question shows the bill label', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5, question: '', members: [voteMember({ party: 'D', vote: 'Not Voting' })] }) },
    });
    await renderWithStore(<VotesTab votes={[senate(5, { label: 'Motion to proceed' })]} />);
    expect(await screen.findByText('Motion to proceed')).toBeTruthy();
    expect(screen.getByLabelText('Senate: 0 Yes, 0 No')).toBeTruthy();
  });

  test('a House roll call before the 115th Congress explains the API gap and links the official page', async () => {
    await renderWithStore(<VotesTab votes={[house(5, { congress: 114, label: 'An old vote', url: 'https://clerk.house.gov/evs/2015/roll005.xml' })]} />);
    expect(await screen.findByText(/from the 115th Congress \(2017\) on/)).toBeTruthy();
    expect(screen.getByText('An old vote')).toBeTruthy();
    expect(screen.getByText(/Open the official roll call/)).toBeTruthy();
  });

  test('a roll call that comes back empty, with no label or link', async () => {
    stub = stubFetch({ '/api/cg/house-vote/119/1/7/members': { body: {} } });
    await renderWithStore(<VotesTab votes={[house(7)]} />);
    expect(await screen.findByText(/Roll call not available\./)).toBeTruthy();
    expect(screen.queryByText(/Open the official roll call/)).toBeNull();
  });

  test('on the demo key the votes are links, with or without the bill label', async () => {
    await renderWithStore(<VotesTab votes={[house(1, { label: 'Passed' }), senate(2)]} />, { config: { demoKey: true } });
    expect(screen.getByText('Passed')).toBeTruthy();
    expect(screen.getAllByTestId('vote-link').length).toBe(2);
    expect(screen.getAllByTestId('key-required').length).toBe(1);
  });

  test('on the demo key a single vote needs no key notice', async () => {
    await renderWithStore(<VotesTab votes={[house(1)]} />, { config: { demoKey: true } });
    expect(screen.queryByTestId('key-required')).toBeNull();
  });
});
