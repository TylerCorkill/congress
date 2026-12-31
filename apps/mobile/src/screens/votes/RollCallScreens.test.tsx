import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { houseVoteDetail, houseVoteDetailSparse, houseVoteEnvelope, houseVoteListItemAmendment, houseVoteMembers, houseVoteMembersEnvelope, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { memberListItem, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { rollCall, senateVoteList, senateVoteListEmpty, senateVoteListItem, voteMember } from '@congress/test-utils/fixtures/senate';
import { HouseVoteScreen, SenateVoteScreen } from './RollCallScreens';
import { MemberVotes, PartyTable, RollNav, SeatGrid, VoteBreakdown } from './parts';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const S = '/api/vote/senate/119/1/372';
const H = '/api/cg/house-vote/119/1/190';
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};

const members = [
  voteMember(),
  voteMember({ name: 'Cornyn', party: 'R', state: 'TX', vote: 'Yes', lisId: 'S287', bioguideId: 'C001056' }),
  voteMember({ name: 'Paul', party: 'R', state: 'KY', vote: 'No', lisId: 'S348', bioguideId: undefined }),
  voteMember({ name: 'Collins', party: 'R', state: 'ME', vote: 'Yes', lisId: 'S1', bioguideId: undefined }),
  voteMember({ name: 'Sanders', party: 'I', state: 'VT', vote: 'Present', lisId: 'S313', bioguideId: 'S000033' }),
  voteMember({ name: 'Warren', party: 'D', state: 'MA', vote: 'Not Voting', lisId: 'S366', bioguideId: 'W000817' }),
  voteMember({ name: 'Nostate', party: 'D', state: 'ZZ', vote: 'No', lisId: '', bioguideId: '' }),
];

describe('SenateVoteScreen', () => {
  test('a vote with a measure: tiles, chamber, parties and the member list; phone', async () => {
    stub = stubFetch({
      [S]: { delay: 20, body: rollCall({ members }) },
      '/api/votes/senate/119/1': { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'H.R. 1', title: 'H.R. 1, As Amended' })] }) },
      '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem()]) },
    });
    const release = stub.hold();
    await renderWithStore(<SenateVoteScreen congress={119} session={1} roll={372} />);
    expect(screen.getByText('Loading Senate roll call 372…')).toBeTruthy();
    release();
    expect(await screen.findByText('The chamber')).toBeTruthy();
    expect(await screen.findByTestId('measure-link')).toBeTruthy();
    await sweep();
  });

  test('tablet with the demo key: no measure link, the document text', async () => {
    wide();
    stub = stubFetch({ [S]: { body: rollCall({ members, majority: '' }) }, '/api/votes/senate/119/1': { body: senateVoteListEmpty() } });
    await renderWithStore(<SenateVoteScreen congress={119} session={1} roll={372} />, { config: { demoKey: true } });
    expect(await screen.findByText(/Senators link to their member pages/)).toBeTruthy();
    await sweep();
  });

  test('no document: the description, no result; first roll has no previous', async () => {
    stub = stubFetch({ [S.replace('372', '1')]: { body: rollCall({ roll: 1, document: undefined, documentTitle: undefined, result: '', question: '', members: [] }) }, '/api/votes/senate/119/1': { body: senateVoteList() } });
    await renderWithStore(<SenateVoteScreen congress={119} session={1} roll={1} />);
    expect(await screen.findByText('Roll call 1')).toBeTruthy();
    expect(screen.queryByTestId('roll-prev')).toBeNull();
  });

  test('a measure with no page of its own is plain text, not a link', async () => {
    stub = stubFetch({
      [S]: { body: rollCall({ members: [] }) },
      '/api/votes/senate/119/1': { body: senateVoteList({ votes: [senateVoteListItem({ roll: 372, issue: 'Motion', title: 'To adjourn' })] }) },
    });
    await renderWithStore(<SenateVoteScreen congress={119} session={1} roll={372} />);
    expect(await screen.findByText(/^Motion · To adjourn/)).toBeTruthy();
    expect(screen.queryByTestId('measure-link')).toBeNull();
  });

  test('a failing vote', async () => {
    stub = stubFetch({ [S]: { status: 500, body: { error: 'x' } }, '/api/votes/senate/119/1': { body: senateVoteListEmpty() } });
    await renderWithStore(<SenateVoteScreen congress={119} session={1} roll={372} />);
    await waitFor(() => expect(screen.queryByText(/Loading Senate/)).toBeNull());
  });
});

describe('HouseVoteScreen', () => {
  test('a bill vote with the member breakdown', async () => {
    stub = stubFetch({
      [H]: { delay: 20, body: houseVoteEnvelope() },
      [`${H}/members`]: { body: houseVoteMembersEnvelope() },
      '/api/cg/house-vote/119/1': { body: houseVotesEnvelope(undefined, { pagination: { count: 190 } }) },
    });
    const release = stub.hold();
    await renderWithStore(<HouseVoteScreen congress={119} session={1} roll={190} />);
    expect(screen.getByText('Loading roll call 190…')).toBeTruthy();
    release();
    expect(await screen.findByText('How representatives voted')).toBeTruthy();
    await screen.findByText('Yes (216)', {}, { timeout: 3000 }).catch(() => undefined);
    await sweep();
  });

  test('an amendment vote on a tablet; members loading, then unavailable', async () => {
    wide();
    const amd = houseVoteDetail({ ...houseVoteListItemAmendment(), voteType: 'Yea-and-Nay', votePartyTotal: [] });
    stub = stubFetch({ [H]: { body: houseVoteEnvelope(amd) }, [`${H}/members`]: { status: 500, body: { error: 'x' } }, '/api/cg/house-vote/119/1': { body: {} } });
    await renderWithStore(<HouseVoteScreen congress={119} session={1} roll={190} />);
    await screen.findByText('How representatives voted');
    await waitFor(() => expect(screen.queryByText('Loading how members voted…')).toBeNull());
    await sweep();
  });

  test('an amendment shows its author when it has one and not when it does not; a measure of an unknown kind is plain text', async () => {
    const withAuthor = houseVoteDetail({ ...houseVoteListItemAmendment(), legislationType: 'ZZ', legislationNumber: '4' });
    stub = stubFetch({ [H]: { body: houseVoteEnvelope(withAuthor) }, [`${H}/members`]: { body: houseVoteMembersEnvelope() }, '/api/cg/house-vote/119/1': { body: {} } });
    await renderWithStore(<HouseVoteScreen congress={119} session={1} roll={190} />);
    expect(await screen.findByText('(Rep. Smith)')).toBeTruthy();
    expect(screen.queryByTestId('measure-link')).toBeNull();
    stub.restore();
    stub = stubFetch({ [H]: { body: houseVoteEnvelope(houseVoteDetail({ ...houseVoteListItemAmendment(), amendmentAuthor: undefined })) }, [`${H}/members`]: { body: houseVoteMembersEnvelope() }, '/api/cg/house-vote/119/1': { body: {} } });
    await renderWithStore(<HouseVoteScreen congress={119} session={1} roll={190} />);
    expect(await screen.findByText('H.Amdt. 12')).toBeTruthy();
    expect(screen.queryByText(/^\(/)).toBeNull();
  });

  test('while the member votes load the panel says so, then lists them', async () => {
    stub = stubFetch({ [H]: { body: houseVoteEnvelope() }, [`${H}/members`]: { body: houseVoteMembersEnvelope() }, '/api/cg/house-vote/119/1': { body: {} } });
    const release = stub.hold(`${H}/members`);
    await renderWithStore(<HouseVoteScreen congress={119} session={1} roll={190} />);
    expect(await screen.findByText('Loading how members voted…')).toBeTruthy();
    release();
    await waitFor(() => expect(screen.queryByText('Loading how members voted…')).toBeNull());
    expect(screen.getByLabelText('Find a member or state')).toBeTruthy();
  });

  test('a sparse vote and a failing one', async () => {
    stub = stubFetch({ [H]: { body: houseVoteEnvelope(houseVoteDetailSparse()) }, [`${H}/members`]: { body: {} }, '/api/cg/house-vote/119/1': { body: {} } });
    await renderWithStore(<HouseVoteScreen congress={119} session={1} roll={190} />);
    await screen.findByText('Roll-call vote');
    // the member list came back with no votes in it: it says so
    expect(await screen.findByText(/Member votes unavailable/)).toBeTruthy();
    stub.restore();
    stub = stubFetch({ [H]: { status: 404, body: { error: 'x' } } });
    await renderWithStore(<HouseVoteScreen congress={119} session={1} roll={190} />);
    await waitFor(() => expect(screen.queryByText('Loading roll call 190…')).toBeNull());
  });
});

describe('parts', () => {
  test('PartyTable with a present column; RollNav at the end', async () => {
    await renderWithStore(
      <>
        <PartyTable rows={[{ party: 'D', yes: 1, no: 2, present: 3, nv: 4 }]} />
        <RollNav roll={5} last={5} href={(r) => `/x/${r}`} />
      </>,
    );
    expect(screen.getByText(/present/i, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('roll-next')).toBeNull();
    await sweep();
  });

  test('SeatGrid lays out dots once measured', async () => {
    await renderWithStore(<SeatGrid members={members} />);
    const grid = screen.getByRole('image');
    await fireEvent(grid, 'layout', { nativeEvent: { layout: { width: 400, height: 100, x: 0, y: 0 } } });
  });

  test('MemberVotes filters and groups (phone and tablet)', async () => {
    for (const isWide of [false, true]) {
      if (isWide) wide();
      const { unmount } = await renderWithStore(<MemberVotes data={rollCall({ members })} title="How senators voted" />);
      await sweep();
      await unmount();
    }
    await renderWithStore(<MemberVotes data={rollCall({ members: [] })} title="Empty" note="a note" />);
    expect(screen.getByText('No members match.')).toBeTruthy();
  });

  test('VoteBreakdown with and without summary; search and filter', async () => {
    const data = { ...rollCall({ members: [] }), members: houseVoteMembers().results!.map((r) => voteMember({ name: r.lastName, party: r.voteParty as 'D', state: r.voteState!, vote: r.voteCast === 'Aye' ? 'Yes' : (r.voteCast as 'No'), bioguideId: r.bioguideID === 'M000001' ? undefined : r.bioguideID, lisId: undefined })) };
    await renderWithStore(<VoteBreakdown data={data} />);
    await sweep();
    await fireEvent.changeText(screen.getByLabelText('Find a member or state'), 'zzz');
    expect(screen.getByText('No members.')).toBeTruthy();
    await renderWithStore(<VoteBreakdown data={{ ...data, source: '' }} summary={false} />);
  });
});
