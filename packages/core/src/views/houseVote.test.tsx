import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { houseVote355, houseVoteDetail, houseVoteDetailSparse, houseVoteEnvelope, houseVoteListItemAmendment, houseVoteMembersEnvelope, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { useHouseVote } from './houseVote';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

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
    expect(result.current.facts).toContainEqual({ label: 'Offered by', text: 'Rep. Smith' });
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

// The page's words: number, title, sentences and facts.
describe('useHouseVote, in words', () => {
  const V355 = '/api/cg/house-vote/119/2/355';
  const BILL = '/api/cg/bill/119/hr/11270';
  const arg355 = { congress: 119, session: 2 as const, roll: 355 };
  const TITLE = 'Farm, Food, and National Security Act of 2026';
  const bill = { body: billEnvelope(billDetail({ number: '11270', title: TITLE })) };
  const load = async (detail = houseVote355(), extra: Parameters<typeof stubFetch>[0] = {}, demoKey = false) => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-20T12:00:00Z'));
    stub = stubFetch({ [V355]: { body: houseVoteEnvelope(detail) }, [`${V355}/members`]: { body: {} }, [BILL]: bill, ...extra });
    const hook = renderHookWithStore(() => useHouseVote(arg355), demoKey ? { config: { demoKey: true } } : undefined);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    return hook.result;
  };
  const plain = (s: string) => s.replaceAll('\u00a0', ' ');
  const fact = (h: ReturnType<typeof useHouseVote>, label: string) => h.facts.find((f) => f.label === label);

  test('House 355: the bill title, both sentences and the facts', async () => {
    const result = await load();
    await waitFor(() => expect(result.current.title).toBe(TITLE));
    const h = result.current;
    expect(h.number).toBe('House vote 355');
    expect(plain(h.statusSentence)).toBe('The House passed it 376 to 43 on December 11.');
    expect(h.splitSentence.replaceAll('\u00a0', ' ')).toBe('Every Democrat who voted said yes. One in five Republicans who voted said no.');
    expect(h.facts).toEqual([
      { label: 'Bill', text: 'H.R. 11270', href: '/bill/119/hr/11270' },
      { label: 'Question', text: 'On passage' },
      { label: 'Result', text: 'Passed' },
      { label: 'Vote type', text: 'Yea-and-Nay' },
      { label: 'Date', text: 'December 11, 2026' },
      { label: 'Time', text: '10:53 a.m.' },
      { label: 'Session', text: '119th Congress, 2nd session', href: '/votes?chamber=house&congress=119&session=2' },
    ]);
    expect(stub.callsTo(BILL)).toHaveLength(1);
  });

  test('ready while the bill is held, titled with its citation', async () => {
    stub = stubFetch({ [V355]: { body: houseVoteEnvelope(houseVote355()) }, [`${V355}/members`]: { body: {} }, [BILL]: bill });
    const release = stub.hold(BILL);
    const { result } = renderHookWithStore(() => useHouseVote(arg355));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.title).toBe('H.R. 11270');
    release();
    await waitFor(() => expect(result.current.title).toBe(TITLE));
  });

  test('a failed bill request leaves the citation', async () => {
    const result = await load(houseVote355(), { [BILL]: { status: 500, body: { error: 'x' } } });
    await waitFor(() => expect(stub.callsTo(BILL)).toHaveLength(1));
    expect(result.current.title).toBe('H.R. 11270');
  });

  test('no bill request with the demo key', async () => {
    const result = await load(houseVote355(), {}, true);
    expect(result.current.title).toBe('H.R. 11270');
    expect(stub.callsTo(/\/bill\//)).toHaveLength(0);
  });

  test('an amendment vote is titled with its bill, and names the amendment', async () => {
    const result = await load(houseVote355({ voteQuestion: 'On Agreeing to the Amendment', amendmentType: 'HAMDT', amendmentNumber: '12' }));
    await waitFor(() => expect(result.current.title).toBe(TITLE));
    expect(fact(result.current, 'Amendment')).toEqual({ label: 'Amendment', text: 'H.Amdt. 12', href: '/amendment/119/hamdt/12' });
    expect(fact(result.current, 'Bill')?.href).toBe('/bill/119/hr/11270');
    expect(fact(result.current, 'Question')?.text).toBe('On agreeing to the amendment H.Amdt. 12');
  });

  test('the Speaker: no measure, so the question is the title', async () => {
    const result = await load(
      houseVote355({ voteQuestion: 'Election of the Speaker', result: 'Johnson (LA)', legislationType: undefined, legislationNumber: undefined, startDate: '2025-01-03T14:33:00-05:00', votePartyTotal: [{ voteParty: 'R' }] }),
    );
    const h = result.current;
    expect(h.title).toBe('Election of the Speaker');
    expect(plain(h.statusSentence)).toBe('Johnson (LA), on January 3, 2025.');
    expect(h.splitSentence).toBe('');
    expect(fact(h, 'Bill')).toBeUndefined();
    expect(fact(h, 'Time')?.text).toBe('2:33 p.m.');
  });

  test('a quorum call', async () => {
    const result = await load(
      houseVote355({ voteQuestion: 'Call by States', legislationType: 'QUORUM', legislationNumber: undefined, votePartyTotal: [{ voteParty: 'R', presentTotal: 219 }, { voteParty: 'D', presentTotal: 214 }] }),
    );
    expect(plain(result.current.statusSentence)).toBe('433 members answered present on December 11.');
    expect(result.current.title).toBe('Call by States');
    expect(stub.callsTo(/\/bill\//)).toHaveLength(0);
  });

  test('a missing date, question and type are left out', async () => {
    const result = await load(houseVote355({ startDate: undefined, voteQuestion: undefined, voteType: undefined, legislationType: undefined, result: undefined }));
    const h = result.current;
    expect(h.title).toBe('House vote 355');
    expect(h.statusSentence).toBe('');
    expect(h.facts.map((f) => f.label)).toEqual(['Session']);
  });

  test('nothing to say before the vote loads', () => {
    stub = stubFetch({ [V355]: { body: {} }, [`${V355}/members`]: { body: {} } });
    const { result } = renderHookWithStore(() => useHouseVote(arg355));
    expect(result.current).toMatchObject({ number: 'House vote 355', title: '', statusSentence: '', splitSentence: '', facts: [] });
  });
});
