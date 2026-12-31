import { afterEach, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { useMeeting } from './committees';

let stub: FetchStub;
afterEach(() => stub?.restore());

test('a witness document keeps its file name as it is when that cannot be decoded', async () => {
  const doc = (file: string) => ({ documentType: 'Statement', url: `https://docs.house.gov/meetings/${file}` });
  stub = stubFetch({
    '/api/cg/committee-meeting/119/house/1': { body: { committeeMeeting: { witnessDocuments: [doc('100%_funding.pdf'), doc('Jos%E9.pdf'), doc('Jane%20Roe.pdf')] } } },
  });
  const view = renderHookWithStore(() => useMeeting({ congress: 119, chamber: 'house', id: '1' }));
  await waitFor(() => expect(view.result.current.m).toBeTruthy());
  expect(view.result.current.m!.docs.map((d) => d.sub)).toEqual(['Witness document · 100%_funding.pdf', 'Witness document · Jos%E9.pdf', 'Witness document · Jane Roe.pdf']);
});
