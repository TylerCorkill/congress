import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { useAmendment } from './amendment';

let stub: FetchStub;
afterEach(() => stub?.restore());

const P = '/api/cg/amendment/119/hamdt/12';
const arg = { congress: 119, type: 'HAMDT', number: '12' };

const amendment = (over: object = {}) => ({
  amendment: {
    purpose: 'Strike section 5',
    description: 'A longer description',
    chamber: 'House',
    submittedDate: '2025-03-01T00:00:00Z',
    proposedDate: '2025-03-02',
    sponsors: [{ fullName: 'Rep. Smith [R-TX-1]', bioguideId: 'S000001' }],
    amendedBill: { congress: 119, type: 'HR', number: '1', title: 'One Big Beautiful Bill Act', url: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' },
    latestAction: { actionDate: '2025-03-03', text: 'On agreeing to the amendment Agreed to by recorded vote.' },
    actions: { count: 1 },
    cosponsors: { count: 2 },
    amendmentsToAmendment: { count: 1 },
    textVersions: { count: 1 },
    ...over,
  },
});

const routes = () => ({
  [P]: { body: amendment() },
  [`${P}/actions`]: {
    body: {
      actions: [
        { actionDate: '2025-03-03', text: 'Agreed to', recordedVotes: [{ chamber: 'House', rollNumber: 5, sessionNumber: 1, url: 'u' }, { chamber: 'Senate', congress: 118, rollNumber: 6, sessionNumber: 2 }, { chamber: 'House', rollNumber: 5, sessionNumber: 1 }, { rollNumber: 0, sessionNumber: 1 }] },
        { actionDate: '2025-03-02', text: 'Offered' },
      ],
    },
  },
  [`${P}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'C1' }] } },
  [`${P}/amendments`]: {
    body: {
      amendments: [
        { congress: 119, type: 'HAMDT', number: '13', description: 'Sub-amendment', latestAction: { actionDate: '2025-03-04', text: 'Rejected' } },
        { congress: 119, type: 'HAMDT', number: '14', purpose: 'Other purpose' },
        { congress: 119, type: 'HAMDT', number: '15' },
      ],
    },
  },
  [`${P}/text`]: { body: { textVersions: [{ type: 'x' }] } },
});

describe('useAmendment', () => {
  test('loads everything and derives the page model', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useAmendment(arg));
    expect(result.current.name).toBe('H.Amdt. 12');
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.page?.otherVotes).toHaveLength(2));
    await waitFor(() => expect(result.current.amendmentItems).toHaveLength(3));
    await waitFor(() => expect(result.current.cosponsors.data).toHaveLength(1));
    await waitFor(() => expect(result.current.text.data).toBeTruthy());
    const { m } = result.current;
    expect(m?.site).toBe('https://www.congress.gov/amendment/119th-congress/house-amendment/12');
    expect(m?.apiPath).toBe('amendment/119/hamdt/12');
    expect(result.current.page?.otherVotes.map((r) => [r.chamber, r.congress])).toEqual([['Senate', 118], ['House', 119]]);
    expect(result.current.amendmentItems[0]).toMatchObject({ label: 'H.Amdt. 13', text: 'Sub-amendment', latest: expect.stringContaining('Rejected') });
    expect(result.current.amendmentItems[1]?.text).toBe('Other purpose');
    expect(result.current.amendmentItems[2]).toMatchObject({ text: '', latest: '' });
    expect(result.current.refreshing).toBe(false);
  });

  test('a Senate amendment with nothing else asks for nothing more', async () => {
    stub = stubFetch({
      '/api/cg/amendment/119/samdt/3': { body: amendment({ actions: undefined, cosponsors: undefined, amendmentsToAmendment: undefined, textVersions: undefined }) },
    });
    const { result } = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SAMDT', number: '3' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m?.site).toBe('https://www.congress.gov/amendment/119th-congress/senate-amendment/3');
    expect(stub.calls).toHaveLength(1);
  });

  test.each([
    [{ congress: 118, number: 5, treatyNumber: 9 }, 'Treaty Doc. 118-9'],
    [{ congress: 118, number: 5 }, 'Treaty Doc. 118-5'],
  ])('a treaty it amends is named in the facts', async (amendedTreaty, label) => {
    stub = stubFetch({ '/api/cg/amendment/119/samdt/3': { body: amendment({ amendedBill: undefined, amendedTreaty, actions: undefined }) } });
    const { result } = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SAMDT', number: '3' }));
    await waitFor(() => expect(result.current.page).toBeTruthy());
    expect(JSON.stringify(result.current.page?.facts)).toContain(label);
  });

  test('a supplemental type has no congress.gov page', async () => {
    stub = stubFetch({ '/api/cg/amendment/119/suamdt/3': { body: amendment({ actions: undefined }) } });
    const { result } = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SUAMDT', number: '3' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m?.site).toBeNull();
  });

  test('refresh bumps and refetches the amendment and its text', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useAmendment(arg));
    await waitFor(() => expect(result.current.text.data).toBeTruthy());
    await waitFor(() => expect(result.current.amendments.data).toBeTruthy());
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(`${P}/actions`).some((c) => c.headers['cache-control'] === 'no-cache')).toBe(true));
    await waitFor(() => expect(stub.callsTo(P)).toHaveLength(2));
    await waitFor(() => expect(stub.callsTo(`${P}/text`)).toHaveLength(2));
  });

  test('an error leaves the page model empty', async () => {
    stub = stubFetch({ [P]: { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useAmendment(arg));
    await waitFor(() => expect(result.current.q.error).toBeTruthy());
    expect(result.current.m).toBeUndefined();
    expect(result.current.actions.loading).toBe(false);
  });
});
