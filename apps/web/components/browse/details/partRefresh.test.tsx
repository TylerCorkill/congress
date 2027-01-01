import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { congressApi } from '@congress/api/generated';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { act, renderWithStore, screen, waitFor } from '@congress/test-utils/render';
import { AmendmentView } from './bills';
import { HearingView } from './committees';
import { NominationView } from './senate';

// A part of a page that cannot be read again keeps what it showed, and says so itself.

let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 31, 12)));
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const N = '/api/cg/nomination/119/1272-16';
const down = { status: 500, body: { error: 'Part is down' } };
const names = (first: string) => ({ body: { nominees: [{ firstName: first, lastName: 'West' }] } });

describe('NominationView after a part could not be read again', () => {
  test('the names and the committees stay, each with its own Try again', async () => {
    const user = userEvent.setup();
    stub = stubFetch({
      [N]: { body: { nomination: { citation: 'PN1272-16', nominees: [{ ordinal: 1 }, { ordinal: 2 }], committees: { count: 1 } } } },
      [`${N}/committees`]: { body: { committees: [{ name: 'Committee on the Judiciary', url: 'https://api.congress.gov/v3/committee/senate/ssju00' }] } },
      [`${N}/hearings`]: { body: { hearings: [] } },
      [`${N}/1`]: names('Zachary'),
      [`${N}/2`]: down,
    });
    const { store } = renderWithStore(<NominationView congress={119} id="1272-16" />);
    expect(await screen.findByText('Zachary West')).toBeInTheDocument();
    // what another visit would read again: the committees and the first position's names, and neither answers
    stub.set({ [`${N}/committees`]: down, [`${N}/1`]: down });
    const held = Object.values(store.getState()[congressApi.reducerPath].queries);
    await act(async () => {
      for (const q of held) {
        if (q?.endpointName === 'getNominationCommittees' || q?.endpointName === 'getNomineesForNominationPosition') {
          const endpoint = congressApi.endpoints[q.endpointName];
          await store.dispatch(endpoint.initiate(q.originalArgs as never, { forceRefetch: true, subscribe: false }) as never);
        }
      }
    });
    expect(await screen.findByText('Part is down')).toBeInTheDocument();
    expect(screen.getByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Committee on the Judiciary' }).length).toBeGreaterThan(0);
    // the other position's Try again reads the names anew: the first keeps those it had
    await user.click(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    await waitFor(() => expect(screen.getAllByText('Couldn’t refresh')).toHaveLength(2));
    expect(screen.getByText('Zachary West')).toBeInTheDocument();
    stub.set({ [`${N}/committees`]: { body: { committees: [] } }, [`${N}/1`]: names('Zed'), [`${N}/2`]: names('Yara') });
    await user.click(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    expect(await screen.findByText('Yara West')).toBeInTheDocument();
  });
});

describe('other record pages after a part could not be read again', () => {
  test('a hearing keeps its witnesses and says so', async () => {
    const user = userEvent.setup();
    const H = '/api/cg/hearing/119/house/63596';
    const M = '/api/cg/committee-meeting/119/house/119640';
    const meeting = { body: { committeeMeeting: { witnesses: [{ name: 'Jane Witness' }] } } };
    stub = stubFetch({
      [H]: { body: { hearing: { title: 'A hearing', chamber: 'House', associatedMeeting: { eventId: '119640', url: 'https://api.congress.gov/v3/committee-meeting/119/house/119640' } } } },
      [M]: meeting,
    });
    const { store } = renderWithStore(<HearingView congress={119} chamber="house" jacket={63596} />);
    expect(await screen.findByText('Jane Witness')).toBeInTheDocument();
    stub.set({ [M]: down });
    const arg = { congress: 119 as const, chamber: 'house' as const, eventId: '119640' };
    await act(async () => {
      await store.dispatch(congressApi.endpoints.getCommitteeMeetingByCongressChamberAndEventId.initiate(arg, { forceRefetch: true, subscribe: false }) as never);
    });
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getByText('Jane Witness')).toBeInTheDocument();
    stub.set({ [M]: meeting });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
  });

  test('an amendment’s text that did not load is asked for alone', async () => {
    const user = userEvent.setup();
    const S = '/api/cg/amendment/119/samdt/2849';
    stub = stubFetch({
      [S]: { body: { amendment: { number: '2849', chamber: 'Senate', textVersions: { count: 1 } } } },
      [`${S}/text`]: down,
    });
    renderWithStore(<AmendmentView congress={119} type="samdt" number="2849" />);
    expect(await screen.findByText('Part is down')).toBeInTheDocument();
    stub.set({ [`${S}/text`]: { body: { textVersions: [{ type: 'Submitted', formats: [] }] } } });
    const before = stub.callsTo(S).length;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Submitted')).toBeInTheDocument();
    expect(stub.callsTo(S)).toHaveLength(before);
  });
});
