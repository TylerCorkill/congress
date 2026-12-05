import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { useCommunication } from './communication';

let stub: FetchStub;
afterEach(() => stub?.restore());

const full = {
  communicationType: { code: 'EC', name: 'Executive Communication' },
  chamber: 'House',
  reportNature: 'A report on things',
  abstract: 'An abstract',
  submittingOfficial: 'Sec. Jones',
  submittingAgency: 'Dept. of Things',
  congressionalRecordDate: '2025-02-01',
  legalAuthority: '5 U.S.C. 1',
  isRulemaking: 'True',
  committees: [{ name: 'Ways and Means', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json', referralDate: '2025-02-02', chamber: 'House' }, { systemCode: 'hsap00' }],
  matchingRequirements: [{ number: 8070 }],
  houseDocument: [{ citation: 'H. Doc. 1', title: 'A doc' }],
};

describe('useCommunication', () => {
  test('House: derives title, facts and linked records', async () => {
    stub = stubFetch({ '/api/cg/house-communication/119/ec/7': { body: { houseCommunication: full } } });
    const { result } = renderHookWithStore(() => useCommunication({ prefix: 'house-communication', congress: 119, type: 'ec', number: 7 }));
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('A report on things');
    expect(m.eyebrow).toBe('EC 7 · Executive Communication · House');
    expect(m.rulemaking).toBe(true);
    expect(m.abstract).toBe('An abstract');
    expect(m.apiPath).toBe('house-communication/119/ec/7');
    expect(m.facts.find((f) => f.k === 'From')?.v).toBe('Sec. Jones · Dept. of Things');
    expect(m.facts.find((f) => f.k === 'Referred')?.v).toBeTruthy();
    expect(m.linked[0]?.items.map((i) => i.label)).toEqual([expect.stringContaining('Ways and Means'), 'HSAP00']);
    expect(m.linked[1]?.items[0]).toEqual({ label: 'Requirement 8070', href: '/house-requirement/8070' });
    expect(m.linked[2]?.items[0]?.label).toBe('H. Doc. 1 · A doc');
    expect(m.crumbs.some((c) => c[0].includes('119th'))).toBe(true);
    expect(stub.callsTo(/senate-communication/)).toHaveLength(0);
    expect(result.current.refreshing).toBe(false);
  });

  test('Senate: sparse; the title falls back to the abstract, then to the number', async () => {
    stub = stubFetch({
      '/api/cg/senate-communication/119/pm/1': { body: { senateCommunication: { abstract: 'Only an abstract', isRulemaking: true, committees: [{}] } } },
      '/api/cg/senate-communication/119/pm/2': { body: { senateCommunication: {} } },
    });
    const a = renderHookWithStore(() => useCommunication({ prefix: 'senate-communication', congress: 119, type: 'pm', number: 1 }));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m?.title).toBe('Only an abstract');
    expect(a.result.current.m?.rulemaking).toBe(true);
    expect(a.result.current.m?.eyebrow).toBe('PM 1');
    expect(a.result.current.m?.linked[0]?.items[0]?.label).toBe('');
    const b = renderHookWithStore(() => useCommunication({ prefix: 'senate-communication', congress: 119, type: 'pm', number: 2 }));
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m?.title).toBe('PM 2');
    expect(b.result.current.m?.abstract).toBeNull();
    expect(b.result.current.m?.rulemaking).toBe(false);
    expect(b.result.current.m?.linked.every((g) => g.items.length === 0)).toBe(true);
  });

  test('refresh refetches; errors leave no model', async () => {
    stub = stubFetch({ '/api/cg/house-communication/119/ec/7': { body: { houseCommunication: full } }, '/api/cg/house-communication/119/ec/8': { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useCommunication({ prefix: 'house-communication', congress: 119, type: 'ec', number: 7 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo('/api/cg/house-communication/119/ec/7')).toHaveLength(2));
    const bad = renderHookWithStore(() => useCommunication({ prefix: 'house-communication', congress: 119, type: 'ec', number: 8 }));
    await waitFor(() => expect(bad.result.current.q.error).toBeTruthy());
    expect(bad.result.current.m).toBeUndefined();
  });
});
