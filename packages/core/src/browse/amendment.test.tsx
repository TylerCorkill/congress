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
    await waitFor(() => expect(result.current.refs).toHaveLength(2));
    await waitFor(() => expect(result.current.amendmentItems).toHaveLength(3));
    await waitFor(() => expect(result.current.cosponsors.data).toHaveLength(1));
    await waitFor(() => expect(result.current.text.data).toBeTruthy());
    const { m } = result.current;
    expect(m?.title).toBe('Strike section 5');
    expect(m?.eyebrow).toContain('H.Amdt. 12');
    expect(m?.outcome?.[0]).toBe('Adopted');
    expect(m?.description).toBe('A longer description');
    expect(m?.target).toEqual({ label: 'H.R. 1', href: '/bill/119/hr/1', title: 'One Big Beautiful Bill Act' });
    expect(m?.site).toBe('https://www.congress.gov/amendment/119th-congress/house-amendment/12');
    expect(m?.apiPath).toBe('amendment/119/hamdt/12');
    expect(m?.facts.find((f) => f.k === 'Cosponsors')?.v).toBe('2');
    expect(m?.facts.find((f) => f.k === 'Sponsor')).toMatchObject({ href: '/member/S000001' });
    expect(m?.linked.map((g) => g.items.length)).toEqual([1, 2, 1]);
    expect(result.current.refs.map((r) => [r.chamber, r.congress])).toEqual([['House', 119], ['Senate', 118]]);
    expect(result.current.amendmentItems[0]).toMatchObject({ label: 'H.Amdt. 13', text: 'Sub-amendment', latest: expect.stringContaining('Rejected') });
    expect(result.current.amendmentItems[1]?.text).toBe('Other purpose');
    expect(result.current.amendmentItems[2]).toMatchObject({ text: '', latest: '' });
    expect(result.current.refreshing).toBe(false);
  });

  test('a treaty target, a Senate amendment and no purpose/description', async () => {
    stub = stubFetch({
      '/api/cg/amendment/119/samdt/3': {
        body: amendment({
          purpose: undefined,
          description: undefined,
          sponsors: undefined,
          amendedBill: undefined,
          amendedTreaty: { congress: 118, number: 5, treatyNumber: 9, url: undefined },
          latestAction: undefined,
          actions: undefined,
          cosponsors: undefined,
          amendmentsToAmendment: undefined,
          textVersions: undefined,
          submittedDate: undefined,
          chamber: undefined,
        }),
      },
    });
    const { result } = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SAMDT', number: '3' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const { m } = result.current;
    expect(m?.title).toBe('Amendment to Treaty Doc. 118-9');
    expect(m?.target?.title).toBe('');
    expect(m?.outcome).toBeNull();
    expect(m?.description).toBeNull();
    expect(m?.site).toBe('https://www.congress.gov/amendment/119th-congress/senate-amendment/3');
    expect(m?.linked[1]?.items).toEqual([]);
    expect(m?.linked[2]?.items).toEqual([]);
    expect(stub.calls).toHaveLength(1);
  });

  test('an amendment to an amendment, a supplemental type, and a name-only title', async () => {
    stub = stubFetch({
      '/api/cg/amendment/119/suamdt/3': { body: amendment({ amendedBill: undefined, sponsors: [{ bioguideId: 'Z1' }], amendedAmendment: { congress: 119, type: 'SAMDT', number: '1', title: undefined, url: undefined } }) },
      '/api/cg/amendment/119/hamdt/5': { body: amendment({ purpose: undefined, description: undefined, amendedBill: undefined, amendedTreaty: { congress: 118, number: 5 } }) },
      '/api/cg/amendment/119/hamdt/4': { body: { amendment: { number: '4' } } },
    });
    const a = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SUAMDT', number: '3' }));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m?.site).toBeNull();
    expect(a.result.current.m?.target?.label).toBe('S.Amdt. 1');
    expect(a.result.current.m?.linked[2]?.items[0]?.label).toBe('');
    const t = renderHookWithStore(() => useAmendment({ congress: 119, type: 'HAMDT', number: '5' }));
    await waitFor(() => expect(t.result.current.m).toBeTruthy());
    expect(t.result.current.m?.title).toBe('Amendment to Treaty Doc. 118-5');
    const b = renderHookWithStore(() => useAmendment({ congress: 119, type: 'HAMDT', number: '4' }));
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m?.title).toBe('H.Amdt. 4');
    expect(b.result.current.m?.facts.find((f) => f.k === 'Cosponsors')?.v).toBeNull();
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
