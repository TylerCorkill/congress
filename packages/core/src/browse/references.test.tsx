import { afterEach, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { useAmendment } from './amendment';
import { useCommunication } from './communication';
import { legItems, treatyItems } from './details';
import { useCrsReport } from './records';

// A reference that came without its number is left out: there is nothing to call it or link to.

let stub: FetchStub;
afterEach(() => stub?.restore());

test('bills and treaties without a number', () => {
  expect(legItems([{}, { congress: 119, type: 'HR' }, { congress: 119, type: 'HR', number: '' }, { congress: 119, type: 'HR', number: 1 }]).map((x) => x.label)).toEqual(['H.R. 1']);
  expect(treatyItems([{}, { congress: 119 }, { number: 2 }, { congress: 119, number: 3 }]).map((x) => x.label)).toEqual(['Treaty Doc. 119-3']);
});

test("a communication's requirements", async () => {
  stub = stubFetch({ '/api/cg/house-communication/119/ec/1': { body: { houseCommunication: { matchingRequirements: [{}, { number: '' }, { number: 8070 }] } } } });
  const view = renderHookWithStore(() => useCommunication({ prefix: 'house-communication', congress: 119, type: 'ec', number: 1 }));
  await waitFor(() => expect(view.result.current.page).toBeTruthy());
  expect(view.result.current.page!.requirements.map((r) => r.label)).toEqual(['Requirement 8070']);
  expect(view.result.current.m!.linked.find((g) => g.section === 'Reporting requirement')!.items.map((r) => r.label)).toEqual(['Requirement 8070']);
});

test("a research report's related legislation and laws", async () => {
  stub = stubFetch({
    '/api/cg/crsreport/R1': { body: { CRSReport: { relatedMaterials: [{ type: 'HR', congress: 119 }, { type: 'HR', congress: 119, number: '1' }, { type: 'PUB' }, { type: 'PUB', number: '119-2' }] } } },
    '/api/cg/crsreport': { body: { CRSReports: [] } },
  });
  const view = renderHookWithStore(() => useCrsReport({ id: 'R1' }));
  await waitFor(() => expect(view.result.current.m).toBeTruthy());
  expect(view.result.current.m!.linked.map((g) => g.items.map((x) => x.label))).toEqual([['H.R. 1'], ['Public Law 119-2']]);
});

test('what an amendment changes, and the amendments to it', async () => {
  const P = '/api/cg/amendment/119/samdt/3';
  stub = stubFetch({
    [P]: { body: { amendment: { amendedBill: { congress: 119, type: 'HR' }, amendedTreaty: { congress: 119 }, amendedAmendment: { congress: 119, type: 'SAMDT' }, amendmentsToAmendment: { count: 2 } } } },
    [`${P}/amendments`]: { body: { amendments: [{ congress: 119, type: 'SAMDT' }, { congress: 119, type: 'SAMDT', number: '4' }] } },
  });
  const view = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SAMDT', number: '3' }));
  await waitFor(() => expect(view.result.current.amendmentItems).toHaveLength(1));
  expect(view.result.current.amendmentItems[0]!.label).toBe('S.Amdt. 4');
  expect(view.result.current.page!.title).toBe('S.Amdt. 3');
  expect(JSON.stringify(view.result.current.page)).not.toMatch(/undefined|NaN/);
  expect(view.result.current.page!.facts.map((f) => f.label)).not.toContain('Amends');
});
