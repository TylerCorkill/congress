import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet, type ScaledSize } from 'react-native';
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

  test('while the actions load it shows a spinner under the title and note', async () => {
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[]} loading note="From the actions" />);
    expect(screen.getByText('Roll-call votes')).toBeTruthy();
    expect(screen.getByText('From the actions')).toBeTruthy();
    expect(screen.getByText('Loading…')).toBeTruthy();
  });

  test('a tally with the members who voted: the breakdown opens and closes, senators without a Bioguide ID are plain text', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/5': {
        body: rollCall({
          roll: 5,
          members: [
            voteMember({ name: 'Wyden', party: 'D', state: 'OR', vote: 'Yes', bioguideId: 'W000779' }),
            voteMember({ name: 'Nobody', party: 'R', state: 'TX', vote: 'No', bioguideId: undefined }),
            voteMember({ name: 'Sanders', party: 'I', state: 'VT', vote: 'Present', bioguideId: 'S000033' }),
          ],
        }),
      },
    });
    const { navigator } = await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[senate(5, { label: 'Passed the Senate' })]} loading={false} />);
    expect(await screen.findByText('1 Yea')).toBeTruthy();
    expect(screen.getByText('1 Nay')).toBeTruthy();
    expect(screen.getByLabelText(/1 present or not voting/)).toBeTruthy();
    expect(screen.getByText('Passed the Senate')).toBeTruthy();
    await fireEvent.press(screen.getByText('How each member voted'));
    await fireEvent.press(screen.getByText('Wyden (OR)'));
    expect(navigator.push).toHaveBeenCalledWith('/member/W000779');
    expect(screen.getByText('Nobody (TX)')).toBeTruthy();
    // Present is a group of its own; nobody was recorded Not Voting, so that group is not drawn
    expect(screen.getByText(/^Present · 1$/i)).toBeTruthy();
    expect(screen.queryByText(/^Not voting · /i)).toBeNull();
    await fireEvent.press(screen.getByText('Hide how each member voted'));
    expect(screen.queryByText('Wyden (OR)')).toBeNull();
  });

  test('on a tablet the member columns are wider than on a phone', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5, members: [voteMember({ name: 'Wyden', party: 'D', state: 'OR', vote: 'Yes' })] }) } });
    const basis = async () => {
      await fireEvent.press(await screen.findByText('How each member voted'));
      let node = screen.getByText('Wyden (OR)').parent;
      while (node && StyleSheet.flatten(node.props.style)?.flexBasis === undefined) node = node.parent;
      return StyleSheet.flatten(node!.props.style).flexBasis;
    };
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[senate(5)]} loading={false} />);
    expect(await basis()).toBe(150);
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[senate(5)]} loading={false} />);
    expect(await basis()).toBe(220);
    jest.restoreAllMocks();
  });

  test('a roll call that fails to load says so and offers the official page when there is one', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/6': { status: 500, body: { error: 'down' } }, '/api/vote/senate/119/1/7': { status: 500, body: { error: 'down' } } });
    await renderWithStore(
      <RollCallsPanel title="Roll-call votes" refs={[senate(6, { url: 'https://www.senate.gov/vote6.xml' }), senate(7)]} loading={false} />,
    );
    await screen.findByText(/Open the official roll call/);
    expect(screen.getAllByText('The roll call could not be loaded.')).toHaveLength(2);
    expect(screen.getAllByText(/Open the official roll call/)).toHaveLength(1);
  });

  test('a House roll call that comes back with no votes is a failure too', async () => {
    stub = stubFetch({ '/api/cg/house-vote/119/1/8/members': { body: {} } });
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[{ chamber: 'House', congress: 119, session: 1, roll: 8 }]} loading={false} />);
    expect(await screen.findByText('The roll call could not be loaded.')).toBeTruthy();
    expect(screen.queryByText('How each member voted')).toBeNull();
  });

  test('on the demo key the tally needs a key', async () => {
    await renderWithStore(<RollCallsPanel title="Roll-call votes" refs={[{ chamber: 'House', congress: 119, session: 1, roll: 5 }]} loading={false} />, { config: { demoKey: true } });
    expect(screen.getByText('The tally needs a congress.gov API key.')).toBeTruthy();
  });
});
