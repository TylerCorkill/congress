import { afterEach, describe, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { houseVoteMembersEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { useRollCall, useSenateBioguide } from './rollCall';

let stub: FetchStub;
afterEach(() => stub?.restore());

describe('useRollCall', () => {
  test('House: maps the member votes into a RollCall', async () => {
    stub = stubFetch({ '/api/cg/house-vote/119/1/190/members': { body: houseVoteMembersEnvelope() } });
    const { result } = renderHookWithStore(() => useRollCall({ chamber: 'House', congress: 119, session: 1, roll: 190 }));
    expect(result.current.isLoading).toBe(true);
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(result.current.data?.chamber).toBe('House');
    expect(result.current.data?.members.length).toBe(4);
    expect(result.current.isLoading).toBe(false);
    expect(stub.callsTo(/senate/)).toHaveLength(0);
  });

  test('House: an envelope with no votes has no data', async () => {
    stub = stubFetch({ '/api/cg/house-vote/119/1/190/members': { body: {} } });
    const { result } = renderHookWithStore(() => useRollCall({ chamber: 'House', congress: 119, session: 1, roll: 190 }));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toBeUndefined();
  });

  test('Senate: the senate.gov route', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/372': { body: rollCall() } });
    const { result } = renderHookWithStore(() => useRollCall({ chamber: 'Senate', congress: 119, session: 1, roll: 372 }));
    await waitFor(() => expect(result.current.data?.roll).toBe(372));
    expect(stub.callsTo(/house-vote/)).toHaveLength(0);
  });

  test('skip loads nothing; errors are reported', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/5': { status: 500, body: { error: 'x' } } });
    const skipped = renderHookWithStore(() => useRollCall({ chamber: 'Senate', congress: 119, session: 1, roll: 5 }, true));
    expect(skipped.result.current.isLoading).toBe(false);
    expect(stub.calls).toHaveLength(0);
    const { result } = renderHookWithStore(() => useRollCall({ chamber: 'Senate', congress: 119, session: 1, roll: 5 }));
    await waitFor(() => expect(result.current.error).toBeTruthy());
  });
});

describe('useSenateBioguide', () => {
  test('maps state|last name to the Bioguide ID for senators only', async () => {
    stub = stubFetch({
      '/api/cg/member/congress/119': {
        body: membersEnvelope([
          memberListItem(),
          memberListItemHouse(),
          memberListItemSparse(),
          memberListItem({ bioguideId: 'T1', terms: { item: [{ startYear: 2000 }] } }),
          memberListItem({ bioguideId: undefined as unknown as string }),
          memberListItem({ bioguideId: 'N2', name: undefined, state: 'Ohio' }),
        ]),
      },
    });
    const { result } = renderHookWithStore(() => useSenateBioguide(119, true));
    await waitFor(() => expect(result.current.size).toBeGreaterThan(0));
    expect(result.current.get('OR|wyden')).toBe('W000779');
    expect([...result.current.keys()].some((k) => k.startsWith('TX'))).toBe(false);
  });

  test('disabled does nothing', () => {
    stub = stubFetch();
    const { result } = renderHookWithStore(() => useSenateBioguide(119, false));
    expect(result.current.size).toBe(0);
    expect(stub.calls).toHaveLength(0);
  });
});
