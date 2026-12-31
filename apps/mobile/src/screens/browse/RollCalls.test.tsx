import { afterEach, describe, expect, jest, test } from '@jest/globals';
import * as WebBrowser from 'expo-web-browser';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import type { VoteRef } from '@congress/core/votes';
import { RollCallsPanel } from './RollCalls';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.clearAllMocks();
});

const senate = (roll: number, over: Partial<VoteRef> = {}): VoteRef => ({ chamber: 'Senate', congress: 119, session: 1, roll, date: '2025-03-01', ...over });

describe('RollCallsPanel', () => {
  test('nothing at all when there is nothing cited and nothing loading', async () => {
    const { toJSON } = await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[]} loading={false} />);
    expect(toJSON()).toBeNull();
  });

  test('while the actions load it shows rows under the title and note', async () => {
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[]} loading note="From the actions" />);
    expect(screen.getByRole('header', { name: 'Roll-call votes' })).toBeTruthy();
    expect(screen.getByText('From the actions')).toBeTruthy();
    expect(screen.getByText('Loading the roll calls…')).toBeTruthy();
  });

  test('a tally: the link, totals, party table, who voted neither way and each member on request', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5 }) } });
    const release = stub.hold();
    const { navigator } = await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[senate(5, { label: 'Passed the Senate' }), senate(5, { roll: 9 })].slice(0, 1)} loading={false} />);
    expect(screen.getByText('Loading the roll call…')).toBeTruthy();
    release();
    expect(await screen.findByText('Nomination Confirmed. 1 voted present and 1 did not vote.')).toBeTruthy();
    // the same totals as the web: two Yes, one No
    expect(screen.getByLabelText("2 yes, 1 no")).toBeTruthy();
    expect(screen.getByText('Passed the Senate')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: /^Senate record vote 5 · / }));
    expect(navigator.push).toHaveBeenCalledWith('/vote/senate/119/1/5', undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'How each member voted' }));
    await fireEvent.press(screen.getByRole('link', { name: /^Wyden .*Yes$/ }));
    expect(navigator.push).toHaveBeenCalledWith('/member/W000779', undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'Hide how each member voted' }));
    expect(screen.queryByText('Wyden')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^Official roll call/ }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(rollCall().source);
  });

  test('the question stands in without a label; a second roll call follows the first; no yes or no, no totals or table', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5, result: '', source: '', members: [voteMember({ vote: 'Not Voting' })] }) },
      '/api/vote/senate/119/1/6': { body: rollCall({ roll: 6, result: 'Agreed to.', question: '', members: [voteMember({ vote: 'Yes' })] }) },
    });
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[senate(5), senate(6)]} loading={false} />);
    expect(await screen.findByText('1 did not vote.')).toBeTruthy();
    expect(screen.getByText('On the Nomination')).toBeTruthy();
    expect(await screen.findByText('Agreed to.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'How each member voted' })).toHaveLength(2);
    expect(screen.getAllByLabelText("1 yes, 0 no")).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /^Official roll call/ })).toHaveLength(1);
  });

  test('with no result text and everyone voting, no sentence is made up', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5, result: '', members: [voteMember({ vote: 'Yes' })] }) } });
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[senate(5)]} loading={false} />);
    expect(await screen.findByLabelText('1 yes, 0 no')).toBeTruthy();
    expect(screen.queryByText(/did not vote|voted present|\.$/)).toBeNull();
  });

  test('a roll call that fails offers to try again and the official page when there is one', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/6': { status: 500, body: { error: 'down' } } });
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[senate(6, { url: 'https://www.senate.gov/vote6.xml' })]} loading={false} />);
    expect(await screen.findByText('The roll call could not be loaded.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Open the official roll call/ }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.senate.gov/vote6.xml');
    stub.restore();
    stub = stubFetch({ '/api/vote/senate/119/1/6': { body: rollCall({ roll: 6 }) } });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'How each member voted' })).toBeTruthy();
  });

  test('a House roll call with no members is a failure, not a count of zero', async () => {
    stub = stubFetch({ '/api/cg/house-vote/119/1/8/members': { body: {} } });
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[{ chamber: 'House', congress: 119, session: 1, roll: 8 }]} loading={false} />);
    expect(await screen.findByText('The roll call could not be loaded.')).toBeTruthy();
    expect(screen.queryByText('How each member voted')).toBeNull();
    expect(screen.queryByText('0')).toBeNull();
  });

  test('before the 115th Congress there is no trying again', async () => {
    stub = stubFetch({ '/api/cg/house-vote/110/1/8/members': { status: 500, body: { error: 'x' } } });
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[{ chamber: 'House', congress: 110, session: 1, roll: 8 }]} loading={false} />);
    expect(await screen.findByText(/115th Congress/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  test('on the demo key the tally needs a key', async () => {
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[{ chamber: 'House', congress: 119, session: 1, roll: 5 }]} loading={false} />, { config: { demoKey: true } });
    expect(screen.getByText('The tally needs a congress.gov API key.')).toBeTruthy();
  });
});
