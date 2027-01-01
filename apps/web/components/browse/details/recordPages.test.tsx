import { afterEach, describe, expect, test } from '@jest/globals';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { recordPageCases, type RecordPageCase } from '@congress/test-utils/fixtures/recordPages';
import { renderWithStore, waitFor } from '@congress/test-utils/render';
import { BoundRecordView, CommunicationView, CrsView, RecordView, RequirementView } from './index';

// Each Record page drawn through its own hook: the phone's test reads the same fixtures.

let stub: FetchStub;
afterEach(() => stub.restore());

/** The page's pieces of text, in order. */
function pieces() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const found: string[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.textContent!.trim()) found.push(n.textContent!.replace(/\u00a0/g, ' '));
  return found;
}

const pages: [string, RecordPageCase, React.ReactElement][] = [
  ['Daily Record', recordPageCases.daily, <RecordView key="p" volume={171} issue={22} />],
  ['Bound Record', recordPageCases.bound, <BoundRecordView key="p" year={1947} month={3} day={17} />],
  ['CRS report', recordPageCases.crs, <CrsView key="p" id="R1" />],
  ['House communication', recordPageCases.house, <CommunicationView key="p" prefix="house-communication" congress={119} type="ec" number={7} />],
  ['Senate communication', recordPageCases.senate, <CommunicationView key="p" prefix="senate-communication" congress={119} type="ec" number={7} />],
  ['requirement', recordPageCases.requirement, <RequirementView key="p" number={8070} offset={0} />],
];

describe('the Record pages show the facts of the record', () => {
  test.each(pages)('%s', async (_, { routes, words, glance, tiles, last }, page) => {
    stub = stubFetch(routes);
    renderWithStore(page);
    await waitFor(() => expect(pieces().join('')).toContain(last));
    for (const word of words) await waitFor(() => expect(pieces().join('')).toContain(word));
    const all = pieces();
    if (glance) expect(all.slice(all.indexOf('At a glance') + 1).slice(0, glance.length)).toEqual(glance);
    for (const [value, label] of tiles ?? []) expect([all[all.indexOf(label) - 1], all[all.indexOf(label) + 1]]).toContain(value);
  });
});
