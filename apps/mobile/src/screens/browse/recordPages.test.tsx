import { afterEach, describe, expect, test } from '@jest/globals';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { recordPageCases, type RecordPageCase } from '@congress/test-utils/fixtures/recordPages';
import { renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { BoundRecordScreen, CommunicationScreen, CrsScreen, DailyRecordScreen, RequirementScreen } from './RecordScreens';

// Each Record screen drawn through its own hook: the web's test reads the same fixtures.

let stub: FetchStub;
afterEach(() => stub.restore());

type Json = { children?: (Json | string)[] | null } | string;

/** The screen's pieces of text, in order. */
function pieces() {
  const found: string[] = [];
  const walk = (node: Json) => {
    if (typeof node === 'string') {
      if (node.trim()) found.push(node.replace(/\u00a0/g, ' '));
    } else node.children?.forEach(walk);
  };
  [screen.toJSON()].flat().forEach((n) => walk(n as Json));
  return found;
}

const pages: [string, RecordPageCase, React.ReactElement][] = [
  ['Daily Record', recordPageCases.daily, <DailyRecordScreen key="p" volume={171} issue={22} />],
  ['Bound Record', recordPageCases.bound, <BoundRecordScreen key="p" year={1947} month={3} day={17} />],
  ['CRS report', recordPageCases.crs, <CrsScreen key="p" id="R1" />],
  ['House communication', recordPageCases.house, <CommunicationScreen key="p" prefix="house-communication" congress={119} type="ec" number={7} />],
  ['Senate communication', recordPageCases.senate, <CommunicationScreen key="p" prefix="senate-communication" congress={119} type="ec" number={7} />],
  ['requirement', recordPageCases.requirement, <RequirementScreen key="p" number={8070} offset={0} />],
];

describe('the Record screens show the facts of the record', () => {
  test.each(pages)('%s', async (_, { routes, words, glance, tiles, last }, page) => {
    stub = stubFetch(routes);
    await renderWithStore(page);
    await waitFor(() => expect(pieces().join('')).toContain(last));
    for (const word of words) await waitFor(() => expect(pieces().join('')).toContain(word));
    const all = pieces();
    if (glance) expect(all.slice(all.indexOf('At a glance') + 1).slice(0, glance.length)).toEqual(glance);
    for (const [value, label] of tiles ?? []) expect([all[all.indexOf(label) - 1], all[all.indexOf(label) + 1]]).toContain(value);
  });
});
