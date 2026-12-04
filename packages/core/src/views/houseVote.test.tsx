import { afterEach, describe, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { houseVoteDetail, houseVoteDetailSparse, houseVoteEnvelope, houseVoteListItemAmendment, houseVoteMembersEnvelope, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { useHouseVote } from './houseVote';

let stub: FetchStub;
afterEach(() => stub?.restore());

const V = '/api/cg/house-vote/119/1/190';
const arg = { congress: 119, session: 1 as const, roll: 190 };

describe('useHouseVote', () => {
  test('loading, then the vote with measure, parties, count and crumbs', async () => {
    stub = stubFetch({
      [V]: { body: houseVoteEnvelope() },
      [`${V}/members`]: { body: houseVoteMembersEnvelope() },
      '/api/cg/house-vote/119/1': { body: houseVotesEnvelope(undefined, { pagination: { count: 250 } }) },
    });
    const { result } = renderHookWithStore(() => useHouseVote(arg));
    expect(result.current.status).toBe('loading');
    expect(result.current.eyebrow).toBe('House roll call 190');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const h = result.current;
    expect(h.eyebrow).toContain('House roll call 190 · ');
    expect(h.measure?.href).toBe('/bill/119/hr/1');
    expect(h.measure?.label).toBe('H.R. 1');
    expect(h.amendment).toBeNull();
    expect(h.when).not.toBe('');
    expect(h.parties.map((p) => p.party)).toEqual(['D', 'R']);
    expect(h.parties[0]).toEqual({ party: 'D', yes: 2, no: 210, present: 0, nv: 3 });
    expect(h.crumbs.at(-1)).toEqual(['Roll 190', null]);
    expect(h.crumbs[2]?.[0]).toBe('119th, 1st session');
    expect(h.apiPath).toBe('house-vote/119/1/190');
    expect(h.rollHref(5)).toBe('/house-vote/119/1/5');
    await waitFor(() => expect(h.members.data || result.current.members.data).toBeTruthy());
    await waitFor(() => expect(result.current.last).toBe(250));
  });

  test('an amendment vote, party totals falling back to voteParty and zeros', async () => {
    const amd = houseVoteDetail({
      ...houseVoteListItemAmendment(),
      votePartyTotal: [{ voteParty: 'I' }, { party: { type: 'R' }, yeaTotal: 1 }, { voteParty: 'D', yeaTotal: 3, nayTotal: 4, presentTotal: 1, notVotingTotal: 2 }],
    });
    stub = stubFetch({ [V]: { body: houseVoteEnvelope(amd) }, [`${V}/members`]: { body: {} } });
    const { result } = renderHookWithStore(() => useHouseVote(arg), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.amendment).toEqual({ label: expect.stringContaining('12'), href: expect.stringContaining('amendment'), author: 'Rep. Smith' });
    expect(result.current.measure).toBeNull();
    expect(result.current.parties.map((p) => p.party)).toEqual(['D', 'I', 'R']);
    expect(result.current.parties[1]).toEqual({ party: 'I', yes: 0, no: 0, present: 0, nv: 0 });
    expect(result.current.last).toBeUndefined();
    expect(stub.callsTo('/api/cg/house-vote/119/1')).toHaveLength(0);
  });

  test('a sparse vote has no parties, date or links', async () => {
    stub = stubFetch({ [V]: { body: houseVoteEnvelope(houseVoteDetailSparse()) }, [`${V}/members`]: { body: {} }, '/api/cg/house-vote/119/1': { body: {} } });
    const { result } = renderHookWithStore(() => useHouseVote(arg));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.parties).toEqual([]);
    expect(result.current.when).toBe('');
    expect(result.current.eyebrow).toBe('House roll call 190');
  });

  test('not found and request errors', async () => {
    stub = stubFetch({ [V]: { body: {} }, [`${V}/members`]: { body: {} } });
    const nf = renderHookWithStore(() => useHouseVote(arg));
    await waitFor(() => expect(nf.result.current.status).toBe('error'));
    expect(nf.result.current.error).toBe('Roll call not found.');
    stub.restore();
    stub = stubFetch({ [V]: { status: 500, body: { error: 'x' } }, [`${V}/members`]: { body: {} } });
    const bad = renderHookWithStore(() => useHouseVote(arg));
    await waitFor(() => expect(bad.result.current.status).toBe('error'));
    expect(bad.result.current.error).not.toBe('Roll call not found.');
  });
});
