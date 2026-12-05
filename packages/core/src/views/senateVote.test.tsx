import { afterEach, describe, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { memberListItem, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { rollCall, senateVoteList, senateVoteListEmpty, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { useSenateVote } from './senateVote';

let stub: FetchStub;
afterEach(() => stub?.restore());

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
