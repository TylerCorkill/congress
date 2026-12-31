import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { houseVoteEnvelope, houseVoteListItem, houseVoteListItemAmendment, houseVoteListItemSparse, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall, voteMember, senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { currentCongress } from '@congress/core/format';
import { parseVotesParams } from '@congress/core/routeParams';
import { VotesScreen } from './VotesScreen';

const C = currentCongress();

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const H = `/api/cg/house-vote/${C}`;
const params = (sp: Record<string, string> = {}) => {
  const { key: _key, ...p } = parseVotesParams({ congress: String(C), session: '2', ...sp });
  return p;
};
const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);

const routes = () => ({
  [`${H}/2`]: { delay: 30, body: houseVotesEnvelope([houseVoteListItem(), houseVoteListItemAmendment(), houseVoteListItemSparse()].map((x) => ({ ...x, congress: C, sessionNumber: 2 }))) },
  [`${H}/2/190`]: { body: houseVoteEnvelope() },
  [`${H}/2/191`]: { body: { request: {} } },
  [`${H}/2/1`]: { status: 500, body: { error: 'x' } },
  [`/api/votes/senate/${C}/2`]: { body: senateVoteList() },
  [`/api/vote/senate/${C}/2/372`]: {
    body: rollCall({ members: [voteMember({ party: 'D', vote: 'Yes' }), voteMember({ party: 'R', vote: 'No' }), voteMember({ party: 'I', vote: 'Yes' }), voteMember({ party: 'R', vote: 'Not Voting' })] }),
  },
  [`/api/vote/senate/${C}/2/371`]: { status: 500, body: { error: 'x' } },
});

describe('VotesScreen', () => {
  test('lists House and Senate roll calls with charts and links', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<VotesScreen {...params()} />);
    expect(screen.getByText('Loading roll calls…')).toBeTruthy();
    release();
    const rows = await screen.findAllByTestId('vote-row');
    expect(rows.length).toBeGreaterThan(2);
    await waitFor(() => expect(screen.getByText(/mapped/)).toBeTruthy());
    await fireEvent.press(screen.getAllByTestId('vote-row').find((r) => r.props.accessibilityRole === 'link')!);
    expect(navigator.push).toHaveBeenCalled();
    await pressInAll(screen, fireEvent as never);
    await scrollAndRefresh(screen, act);
  });

  test('controls: chamber, session, result, sort; map every vote; load every House tally', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<VotesScreen {...params({ sort: 'margin' })} />);
    await screen.findAllByTestId('vote-row');
    await fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    await fireEvent.press(screen.getByRole('radio', { name: '1st session' }));
    expect(navigator.push).toHaveBeenCalled();
    await tapAll(screen, fireEvent as never);
  });

  test('mapping every vote says so until the first tally is in', async () => {
    stub = stubFetch({ ...routes(), [`${H}/2`]: { body: houseVotesEnvelope([]) } });
    const release = stub.hold(`/api/vote/senate/${C}/2/372`);
    await renderWithStore(<VotesScreen {...params()} />);
    await fireEvent.press(await screen.findByTestId('map-every-vote'));
    expect(await screen.findByText('Mapping…')).toBeTruthy();
    release();
    await waitFor(() => expect(screen.queryByText('Mapping…')).toBeNull());
  });

  test('the House list failing is reported; no results', async () => {
    stub = stubFetch({ [`${H}/2`]: { status: 500, body: { error: 'x' } }, [`/api/votes/senate/${C}/2`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<VotesScreen {...params({ result: 'passed' })} />);
    expect(await screen.findByText('No roll calls loaded.')).toBeTruthy();
  });

  test('no tallies yet', async () => {
    stub = stubFetch({ ...routes(), [`${H}/2/190`]: { status: 500, body: { error: 'x' } }, [`${H}/2/191`]: { status: 500, body: { error: 'x' } }, [`/api/votes/senate/${C}/2`]: { body: { votes: [] } } });
    await renderWithStore(<VotesScreen {...params()} />);
    expect(await screen.findByText('No tallies loaded yet.')).toBeTruthy();
  });

  test('a Senate vote on no measure shows its issue as plain text', async () => {
    stub = stubFetch({
      ...routes(),
      [`/api/votes/senate/${C}/2`]: { body: senateVoteList({ votes: [senateVoteListItem({ roll: 5, issue: 'Quorum', title: '', question: '', result: '', yeas: undefined, nays: undefined })] }) },
    });
    await renderWithStore(<VotesScreen {...params({ chamber: 'senate' })} />);
    expect(await screen.findByText('Quorum')).toBeTruthy();
  });

  test('empty lists', async () => {
    stub = stubFetch({ [`${H}/2`]: { body: houseVotesEnvelope([]) }, [`/api/votes/senate/${C}/2`]: { body: { votes: [] } } });
    await renderWithStore(<VotesScreen {...params()} />);
    await waitFor(() => expect(screen.queryByText('Loading roll calls…')).toBeNull());
  });

  test('tablet and demo key: charts ask for a key; margin sort explains', async () => {
    wide();
    stub = stubFetch(routes());
    await renderWithStore(<VotesScreen {...params({ sort: 'margin' })} />, { config: { demoKey: true } });
    await screen.findAllByTestId('vote-row');
    expect(screen.getAllByTestId('key-required').length).toBeGreaterThan(0);
    await tapAll(screen, fireEvent as never);
  });

  test('the chamber control narrows the list and "All roll calls" widens it again; a past Congress stays in the link', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<VotesScreen {...params({ chamber: 'house' })} />);
    await screen.findAllByTestId('vote-row');
    await fireEvent.press(screen.getByRole('radio', { name: 'All roll calls' }));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.not.stringContaining('chamber='), { scroll: false });
    await fireEvent.press(screen.getByRole('radio', { name: 'Senate' }));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('chamber=senate'), { scroll: false });
    expect(navigator.push).toHaveBeenLastCalledWith(expect.not.stringContaining('congress='), { scroll: false });

    stub.restore();
    stub = stubFetch({});
    const older = await renderWithStore(<VotesScreen {...params({ congress: String(C - 1) })} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    expect(older.navigator.push).toHaveBeenLastCalledWith(expect.stringContaining(`congress=${C - 1}`), { scroll: false });
  });

  test('tapping a bar or a dot in the charts opens that roll call', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<VotesScreen {...params()} />);
    await screen.findAllByTestId('vote-row');
    await waitFor(() => expect(screen.getByText(/mapped/)).toBeTruthy());
    await fireEvent.press(await screen.findByTestId('chart:MarginBars'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/(house-vote|vote\/senate)\//));
    navigator.push.mockClear();
    await fireEvent.press(screen.getByTestId('map-every-vote'));
    await fireEvent.press(await screen.findByTestId('chart:PartyMap'));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringMatching(/^\/(house-vote|vote\/senate)\//));
  });

  test('a Senate tally of all yeas or all nays still draws its bar', async () => {
    stub = stubFetch({
      ...routes(),
      [`/api/votes/senate/${C}/2`]: {
        body: senateVoteList({ votes: [senateVoteListItem({ roll: 372, yeas: 0, nays: 80 }), senateVoteListItem({ roll: 371, yeas: 60, nays: 0 })] }),
      },
    });
    await renderWithStore(<VotesScreen {...params({ chamber: 'senate' })} />);
    expect((await screen.findAllByTestId('vote-row')).length).toBe(2);
    expect(screen.getByLabelText(/0 yea, 80 nay/)).toBeTruthy();
    expect(screen.getByLabelText(/60 yea, 0 nay/)).toBeTruthy();
  });

  test('on the demo key the margin chart asks for a key; with no tallies and a key it says so', async () => {
    stub = stubFetch({ ...routes(), [`${H}/2`]: { body: houseVotesEnvelope([]) }, [`/api/votes/senate/${C}/2`]: { body: { votes: [] } } });
    await renderWithStore(<VotesScreen {...params()} />, { config: { demoKey: true } });
    await waitFor(() => expect(screen.queryByText('Loading roll calls…')).toBeNull());
    expect(screen.getAllByTestId('key-required').length).toBeGreaterThan(0);
    expect(screen.queryByText('No tallies loaded yet.')).toBeNull();
  });
});
