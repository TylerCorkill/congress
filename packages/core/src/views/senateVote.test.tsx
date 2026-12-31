import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { memberListItem, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { rollCall, senateVote301, senateVoteList, senateVoteListEmpty, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { useSenateVote } from './senateVote';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const arg = { congress: 119, session: 1, roll: 372 };
const R = '/api/vote/senate/119/1/372';

describe('useSenateVote', () => {
  test('loads the vote, its menu row and Bioguide IDs', async () => {
    stub = stubFetch({
      [R]: { body: rollCall() },
      '/api/votes/senate/119/1': { body: senateVoteList() },
      '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem()]) },
    });
    const { result } = renderHookWithStore(() => useSenateVote(arg));
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(result.current.measure).toBeTruthy());
    const v = result.current;
    expect(v.last).toBe(372);
    expect(v.date).toBe('Jul 15, 2025');
    expect(v.crumbs.at(-1)).toEqual(['Vote 372', null]);
    expect(v.apiPath).toBe('vote/senate/119/1/372');
    expect(v.rollHref(3)).toBe('/vote/senate/119/1/3');
    expect(v.parties.length).toBeGreaterThan(0);
    expect(v.measure?.label).toContain('PN100');
    await waitFor(() => expect(result.current.data?.members.find((m) => m.name === 'Wyden')?.bioguideId).toBe('W000779'));
  });

  test('menu title that repeats the issue, and an issue with no title', async () => {
    stub = stubFetch({
      [R]: { body: rollCall({ date: 'August 10, 2021,  12:00 PM' }) },
      '/api/votes/senate/119/1': { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'H.R. 1', title: 'H.R. 1, As Amended' })] }) },
    });
    const a = renderHookWithStore(() => useSenateVote(arg), { config: { demoKey: true } });
    await waitFor(() => expect(a.result.current.measure).toBeTruthy());
    expect(a.result.current.measure?.label).toBe('H.R. 1, As Amended');
    stub.restore();
    stub = stubFetch({ [R]: { body: rollCall() }, '/api/votes/senate/119/1': { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'H.R. 1', title: '' })] }) } });
    const b = renderHookWithStore(() => useSenateVote(arg), { config: { demoKey: true } });
    await waitFor(() => expect(b.result.current.measure).toBeTruthy());
    expect(b.result.current.measure?.label).toBe('H.R. 1');
  });

  test('without a menu row: date comes from the XML, no measure; an unparsable date is empty', async () => {
    stub = stubFetch({
      [R]: { body: rollCall({ date: 'August 10, 2021,  12:00 PM' }) },
      '/api/votes/senate/119/1': { body: senateVoteListEmpty() },
    });
    const { result } = renderHookWithStore(() => useSenateVote(arg), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(result.current.date).toBe('August 10, 2021'));
    expect(result.current.measure).toBeNull();
    expect(result.current.last).toBeUndefined();
    stub.restore();
    stub = stubFetch({ [R]: { body: rollCall({ date: '??' }) }, '/api/votes/senate/119/1': { body: senateVoteListEmpty() } });
    const bad = renderHookWithStore(() => useSenateVote(arg), { config: { demoKey: true } });
    await waitFor(() => expect(bad.result.current.status).toBe('ready'));
    expect(bad.result.current.date).toBe('');
    expect(bad.result.current.parties.length).toBeGreaterThanOrEqual(0);
  });

  test('errors', async () => {
    stub = stubFetch({ [R]: { status: 500, body: { error: 'x' } }, '/api/votes/senate/119/1': { body: senateVoteListEmpty() } });
    const { result } = renderHookWithStore(() => useSenateVote(arg), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.parties).toEqual([]);
    expect(result.current.error).not.toBe('Roll call not found.');
    stub.restore();
    stub = stubFetch({ [R]: { body: null }, '/api/votes/senate/119/1': { body: senateVoteListEmpty() } });
    const nf = renderHookWithStore(() => useSenateVote(arg), { config: { demoKey: true } });
    await waitFor(() => expect(nf.result.current.status).toBe('error'));
  });
});

// The page's words: number, title, sentences and facts.
describe('useSenateVote, in words', () => {
  const V = '/api/vote/senate/119/2/301';
  const BILL = '/api/cg/bill/119/hr/2347';
  const arg301 = { congress: 119, session: 2, roll: 301 };
  const TITLE = 'The bill as it is now';
  const bill = { body: billEnvelope(billDetail({ number: '2347', title: TITLE })) };
  const NOMINEE = 'Zachary Paul West, of Oklahoma, to be United States District Judge for the Eastern District of Oklahoma';
  const item = senateVoteListItem({ roll: 301, date: '2026-12-10', issue: 'PN1272-16', result: 'Confirmed', title: `Confirmation: ${NOMINEE}` });
  type Over = Parameters<typeof senateVote301>[0];
  const load = async (over: Over = {}, menu = [item], { demoKey = false, extra = {} as Parameters<typeof stubFetch>[0] } = {}) => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-20T12:00:00Z'));
    stub = stubFetch({
      [V]: { body: senateVote301(over) },
      '/api/votes/senate/119/2': { body: senateVoteList({ session: 2, votes: menu }) },
      '/api/cg/member/congress/119': { body: membersEnvelope([]) },
      [BILL]: bill,
      ...extra,
    });
    const hook = renderHookWithStore(() => useSenateVote(arg301), demoKey ? { config: { demoKey: true } } : undefined);
    await waitFor(() => expect(hook.result.current.status).toBe('ready'));
    await waitFor(() => expect(hook.result.current.last).toBeDefined());
    return hook.result;
  };
  const plain = (s: string) => s.replaceAll('\u00a0', ' ');
  const fact = (h: ReturnType<typeof useSenateVote>, label: string) => h.facts.find((f) => f.label === label);
  const onBill: Over = { document: 'H.R. 2347', documentTitle: 'Old text', questionShort: 'On Passage of the Bill', resultShort: 'Bill Passed' };
  const billRow = [senateVoteListItem({ roll: 301, date: '2026-12-10', issue: 'H.R. 2347', result: 'Passed', title: 'H.R. 2347; A bill about something else' })];

  test('Senate 301: a confirmation, 51 to 46', async () => {
    const h = (await load()).current;
    expect(h.number).toBe('Senate vote 301');
    expect(h.title).toBe(NOMINEE);
    expect(plain(h.statusSentence)).toBe('The Senate confirmed the nominee 51 to 46 on December 10.');
    expect(plain(h.splitSentence)).toBe('Every Republican who voted said yes. Every Democrat who voted said no.');
    expect(h.facts).toEqual([
      { label: 'Nomination', text: 'PN1272-16', href: '/nomination/119/1272-16' },
      { label: 'Question', text: 'On the nomination' },
      { label: 'Result', text: 'Confirmed' },
      { label: 'Needed', text: 'A simple majority' },
      { label: 'Date', text: 'December 10, 2026' },
      { label: 'Time', text: '11:50 a.m.' },
      { label: 'Session', text: '119th Congress, 2nd session', href: '/votes?chamber=senate&congress=119&session=2' },
    ]);
    expect(stub.callsTo(/\/bill\//)).toHaveLength(0);
  });

  test('a bill: its own title, never the senate.gov text', async () => {
    const result = await load(onBill, billRow);
    await waitFor(() => expect(result.current.title).toBe(TITLE));
    expect(fact(result.current, 'Bill')).toEqual({ label: 'Bill', text: 'H.R. 2347', href: '/bill/119/hr/2347' });
    expect(stub.callsTo(BILL)).toHaveLength(1);
  });

  test('ready while the bill is held, titled with its citation', async () => {
    stub = stubFetch({ [V]: { body: senateVote301(onBill) }, '/api/votes/senate/119/2': { body: senateVoteList({ votes: billRow }) }, '/api/cg/member/congress/119': { body: membersEnvelope([]) }, [BILL]: bill });
    const release = stub.hold(BILL);
    const { result } = renderHookWithStore(() => useSenateVote(arg301));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.title).toBe('H.R. 2347');
    release();
    await waitFor(() => expect(result.current.title).toBe(TITLE));
  });

  test('a failed bill request leaves the citation', async () => {
    const result = await load(onBill, billRow, { extra: { [BILL]: { status: 500, body: { error: 'x' } } } });
    await waitFor(() => expect(stub.callsTo(BILL)).toHaveLength(1));
    expect(result.current.title).toBe('H.R. 2347');
  });

  test('no bill request with the demo key', async () => {
    const result = await load(onBill, billRow, { demoKey: true });
    expect(result.current.title).toBe('H.R. 2347');
    expect(stub.callsTo(/\/bill\//)).toHaveLength(0);
  });

  test('an amendment vote is titled with the bill it amends', async () => {
    const result = await load(
      { document: undefined, documentTitle: undefined, amendment: 'S.Amdt. 6883', amendmentTo: 'H.R. 2347', questionShort: 'On the Amendment', resultShort: 'Amendment Agreed to' },
      billRow,
    );
    await waitFor(() => expect(result.current.title).toBe(TITLE));
    const h = result.current;
    expect(fact(h, 'Amendment')).toEqual({ label: 'Amendment', text: 'S.Amdt. 6883', href: '/amendment/119/samdt/6883' });
    expect(fact(h, 'Bill')?.href).toBe('/bill/119/hr/2347');
    expect(fact(h, 'Question')?.text).toBe('On the amendment S.Amdt. 6883');
    expect(plain(h.statusSentence)).toBe('Amendment Agreed to, 51 to 46, on December 10.');
  });

  test('a treaty', async () => {
    const result = await load(
      { document: 'Treaty Doc. 117-3', documentTitle: 'Protocols', questionShort: 'On the Resolution of Ratification', resultShort: 'Resolution of Ratification Agreed to', majority: '2/3' },
      [senateVoteListItem({ roll: 301, issue: 'Treaty Doc. 117-3', title: 'Resolution of Ratification for Treaty Document No. 117-3' })],
    );
    const h = result.current;
    expect(h.title).toBe('Resolution of Ratification for Treaty Document No. 117-3');
    expect(fact(h, 'Treaty')).toEqual({ label: 'Treaty', text: 'Treaty Doc. 117-3', href: '/treaty/117/3' });
    expect(fact(h, 'Needed')?.text).toBe('Two thirds');
    expect(fact(h, 'Question')?.text).toBe('On the Resolution of Ratification');
  });

  test('an impeachment', async () => {
    const result = await load({ document: undefined, questionShort: 'Guilty or Not Guilty', resultShort: 'Not Guilty' }, [senateVoteListItem({ roll: 301, date: '2026-12-10', issue: '' })]);
    expect(plain(result.current.statusSentence)).toBe('Not Guilty, 51 to 46, on December 10.');
    expect(result.current.splitSentence).toMatch(/A yes is a vote of guilty\.$/);
    // No measure: the question is the title.
    expect(result.current.title).toBe('Guilty or Not Guilty');
  });

  test('missing from the menu: the XML date and the vote\'s own result', async () => {
    const result = await load({}, [senateVoteListItem({ roll: 1 })]);
    const h = result.current;
    expect(h.title).toBe(NOMINEE);
    expect(fact(h, 'Result')?.text).toBe('Nomination Confirmed');
    expect(fact(h, 'Date')?.text).toBe('December 10, 2026');
    expect(plain(h.statusSentence)).toBe('The Senate confirmed the nominee 51 to 46 on December 10.');
  });

  test('a vote without the short fields, date or majority', async () => {
    const result = await load({ questionShort: undefined, resultShort: undefined, date: '', majority: undefined, question: 'On Something', result: 'Agreed to' }, [senateVoteListItem({ roll: 1 })]);
    const h = result.current;
    expect(plain(h.statusSentence)).toBe('Agreed to, 51 to 46.');
    expect(h.facts.map((f) => f.label)).toEqual(['Nomination', 'Question', 'Result', 'Session']);
  });

  test('an amendment with no measure and no number', async () => {
    const result = await load({ document: undefined, amendment: 'an amendment', description: 'Doe Amdt.', documentTitle: undefined }, [senateVoteListItem({ roll: 301, issue: '', title: '' })]);
    expect(result.current.title).toBe('Doe Amdt.');
    expect(fact(result.current, 'Amendment')).toEqual({ label: 'Amendment', text: 'an amendment' });
  });

  test('with nothing to call it, the number is the title', async () => {
    const result = await load({ document: undefined, question: '', questionShort: undefined, description: '', documentTitle: undefined }, [senateVoteListItem({ roll: 1 })]);
    expect(result.current.title).toBe('Senate vote 301');
  });

  test('nothing to say before the vote loads', () => {
    stub = stubFetch({ [V]: { body: senateVote301() }, '/api/votes/senate/119/2': { body: senateVoteListEmpty() } });
    const { result } = renderHookWithStore(() => useSenateVote(arg301), { config: { demoKey: true } });
    expect(result.current).toMatchObject({ number: 'Senate vote 301', title: '', statusSentence: '', splitSentence: '', facts: [] });
  });
});
