// Every app/**/page.tsx: parse the route, render the matching view with the parsed props
// (the views are mocked to inert components), or call notFound() for an invalid route.
import { describe, expect, test, jest } from '@jest/globals';
import { holdDate } from '@congress/test-utils/clock';
import type { ComponentType, ReactElement } from 'react';

function stubViews(names: string[]) {
  return Object.fromEntries(names.map((n) => [n, Object.assign(() => null, { displayName: n })]));
}
jest.mock('@/components/views/BillsView', () => stubViews(['BillsView']));
jest.mock('@/components/views/MembersView', () => stubViews(['MembersView']));
jest.mock('@/components/views/VotesView', () => stubViews(['VotesView']));
jest.mock('@/components/views/SearchView', () => stubViews(['SearchView']));
jest.mock('@/components/views/BillView', () => stubViews(['BillView']));
jest.mock('@/components/views/MemberView', () => stubViews(['MemberView']));
jest.mock('@/components/views/SenateVoteView', () => stubViews(['SenateVoteView']));
jest.mock('@/components/fingerprint/FingerprintView', () => stubViews(['FingerprintView']));
jest.mock('@/components/browse/BrowseViews', () => stubViews(['HubView', 'CollectionView']));
jest.mock('@/components/browse/details', () =>
  stubViews(['AmendmentView', 'BoundRecordView', 'MeetingView', 'PrintView', 'ReportView', 'CommitteeView', 'CrsView', 'RecordView', 'HearingView', 'CommunicationView', 'RequirementView', 'HouseVoteView', 'NominationView', 'TreatyView']),
);

type Page = (props: never) => Promise<ReactElement> | ReactElement;
type Case = { file: string; view: string; params?: Record<string, unknown>; search?: Record<string, string | string[] | undefined>; bad?: Record<string, unknown> };

const cases: Case[] = [
  { file: 'amendment/[congress]/[type]/[number]', view: 'AmendmentView', params: { congress: '119', type: 'samdt', number: '5' }, bad: { congress: '!!', type: 'samdt', number: '5' } },
  { file: 'bill/[congress]/[type]/[number]', view: 'BillView', params: { congress: '119', type: 'hr', number: '1' }, bad: { congress: '119', type: 'zz', number: '1' } },
  { file: 'bound-congressional-record/[year]/[month]/[day]', view: 'BoundRecordView', params: { year: '2024', month: '5', day: '6' }, bad: { year: 'x', month: '5', day: '6' } },
  { file: 'committee-meeting/[congress]/[chamber]/[id]', view: 'MeetingView', params: { congress: '119', chamber: 'house', id: '1234' }, bad: { congress: '!!', chamber: 'house', id: '1' } },
  { file: 'committee-print/[congress]/[chamber]/[jacket]', view: 'PrintView', params: { congress: '119', chamber: 'house', jacket: '1234' }, bad: { congress: '!!', chamber: 'house', jacket: '1' } },
  { file: 'committee-report/[congress]/[type]/[number]', view: 'ReportView', params: { congress: '119', type: 'hrpt', number: '5' }, bad: { congress: '!!', type: 'hrpt', number: '5' } },
  { file: 'committee/[chamber]/[code]', view: 'CommitteeView', params: { chamber: 'senate', code: 'ssju00' }, search: { tab: 'bills' }, bad: { chamber: 'nope', code: 'x' } },
  { file: 'crsreport/[id]', view: 'CrsView', params: { id: 'R1234' }, bad: { id: '' } },
  { file: 'daily-congressional-record/[volume]/[issue]', view: 'RecordView', params: { volume: '170', issue: '12' }, bad: { volume: 'x', issue: '1' } },
  { file: 'fingerprint/[congress]', view: 'FingerprintView', params: { congress: '119' }, search: { party: 'D' }, bad: { congress: '!!' } },
  { file: 'hearing/[congress]/[chamber]/[jacket]', view: 'HearingView', params: { congress: '119', chamber: 'house', jacket: '1234' }, bad: { congress: '!!', chamber: 'house', jacket: '1' } },
  { file: 'house-communication/[congress]/[type]/[number]', view: 'CommunicationView', params: { congress: '119', type: 'ec', number: '5' }, bad: { congress: '!!', type: 'ec', number: '5' } },
  { file: 'senate-communication/[congress]/[type]/[number]', view: 'CommunicationView', params: { congress: '119', type: 'ec', number: '5' }, bad: { congress: '!!', type: 'ec', number: '5' } },
  { file: 'house-requirement/[number]', view: 'RequirementView', params: { number: '8070' }, bad: { number: 'x' } },
  { file: 'house-vote/[congress]/[session]/[roll]', view: 'HouseVoteView', params: { congress: '119', session: '1', roll: '5' }, bad: { congress: '!!', session: '1', roll: '5' } },
  { file: 'member/[id]', view: 'MemberView', params: { id: 'A000360' }, bad: { id: '!!' } },
  { file: 'nomination/[congress]/[id]', view: 'NominationView', params: { congress: '119', id: '1272-5' }, bad: { congress: '!!', id: '1' } },
  { file: 'treaty/[congress]/[number]/[[...suffix]]', view: 'TreatyView', params: { congress: '118', number: '5', suffix: ['a'] }, bad: { congress: '!!', number: '5' } },
  { file: 'vote/senate/[congress]/[session]/[roll]', view: 'SenateVoteView', params: { congress: '119', session: '1', roll: '5' }, bad: { congress: '!!', session: '1', roll: '5' } },
  { file: 'browse/[key]', view: 'CollectionView', params: { key: 'nominations' }, search: {}, bad: { key: 'no-such-collection' } },
  { file: 'page', view: 'BillsView', search: { congress: '118' } },
  { file: 'members/page', view: 'MembersView', search: { state: 'OR' } },
  { file: 'votes/page', view: 'VotesView', search: { chamber: 'house' } },
  { file: 'search/page', view: 'SearchView', search: { q: 'hr 1' } },
  { file: 'browse/page', view: 'HubView' },
];

function load(file: string): Page {
  const path = file === 'page' || file.endsWith('/page') ? file : `${file}/page`;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require(`./${path}`) as { default: Page }).default;
}
const call = (page: Page, params?: unknown, search?: unknown) => (page as (p: unknown) => Promise<ReactElement>)({ params: Promise.resolve(params), searchParams: Promise.resolve(search ?? {}) });

// What each case's tab says, from its address alone.
const TITLES: Record<string, string> = {
  'amendment/[congress]/[type]/[number]': 'S.Amdt. 5, 119th Congress',
  'bill/[congress]/[type]/[number]': 'H.R. 1, 119th Congress',
  'bound-congressional-record/[year]/[month]/[day]': 'Bound Congressional Record, May 6, 2024',
  'committee-meeting/[congress]/[chamber]/[id]': 'House meeting 1234, 119th Congress',
  'committee-print/[congress]/[chamber]/[jacket]': 'House print 1234, 119th Congress',
  'committee-report/[congress]/[type]/[number]': 'H. Rept. 119-5',
  'committee/[chamber]/[code]': 'Senate committee ssju00',
  'crsreport/[id]': 'CRS report R1234',
  'daily-congressional-record/[volume]/[issue]': 'Daily Congressional Record, volume 170, issue 12',
  'fingerprint/[congress]': 'What Democrats work on, 119th Congress',
  'hearing/[congress]/[chamber]/[jacket]': 'House hearing 1234, 119th Congress',
  'house-communication/[congress]/[type]/[number]': 'House communication EC 5, 119th Congress',
  'senate-communication/[congress]/[type]/[number]': 'Senate communication EC 5, 119th Congress',
  'house-requirement/[number]': 'House reporting requirement 8070',
  'house-vote/[congress]/[session]/[roll]': 'House vote 5, 119th Congress, 1st session',
  'member/[id]': 'Member A000360',
  'nomination/[congress]/[id]': 'Nomination PN1272-5, 119th Congress',
  'treaty/[congress]/[number]/[[...suffix]]': 'Treaty Doc. 118-5a',
  'vote/senate/[congress]/[session]/[roll]': 'Senate vote 5, 119th Congress, 1st session',
  'browse/[key]': 'Nominations',
  page: 'Bills',
  'members/page': 'Members',
  'votes/page': 'Votes',
  'search/page': 'Search: hr 1',
  'browse/page': 'All collections',
};

type Meta = { metadata?: { title: string }; generateMetadata?: (p: unknown) => Promise<{ title: string }> };
const titleOf = async (file: string, params?: unknown, search?: unknown) => {
  const path = file === 'page' || file.endsWith('/page') ? file : `${file}/page`;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const m = require(`./${path}`) as Meta;
  return m.metadata?.title ?? (await m.generateMetadata!({ params: Promise.resolve(params), searchParams: Promise.resolve(search ?? {}) })).title;
};

describe('page titles', () => {
  test.each(cases)('$file is named in the tab', async ({ file, params, search }) => {
    holdDate();
    await expect(titleOf(file, params, search)).resolves.toBe(`${TITLES[file]} | Congress`);
  });

  test.each(cases.filter((c) => c.bad))('$file: a route that does not exist says so', async ({ file, bad }) => {
    await expect(titleOf(file, bad)).resolves.toBe('Page not found | Congress');
  });
});

describe('pages', () => {
  test.each(cases)('$file renders $view', async ({ file, view, params, search }) => {
    const el = await call(load(file), params, search);
    expect((el.type as ComponentType & { displayName?: string }).displayName).toBe(view);
  });

  test.each(cases.filter((c) => c.bad))('$file rejects an invalid route', async ({ file, bad }) => {
    await expect(call(load(file), bad)).rejects.toThrow('NEXT_NOT_FOUND');
  });

  test('the key of a parsed route is passed as the React key, not as a prop', async () => {
    const el = await call(load('bill/[congress]/[type]/[number]'), { congress: '119', type: 'hr', number: '1' });
    expect(el.key).not.toBeNull();
    expect(Object.keys((el as { props: object }).props)).not.toContain('key');
  });

  test("the bill page passes ?tab= on, outside its key", async () => {
    const at = (tab?: string) => call(load('bill/[congress]/[type]/[number]'), { congress: '119', type: 'hr', number: '1' }, tab ? { tab } : {});
    const [plain, text, odd] = await Promise.all([at(), at('text'), at('nonsense')]);
    expect(text.props).toMatchObject({ tab: 'text' });
    expect(text.key).toBe(plain.key);
    expect(odd.props).not.toHaveProperty('tab');
  });

  test('the search page keys on the query', async () => {
    const el = await call(load('search/page'), undefined, { q: 'abc' });
    expect(el.key).toBe('abc');
    expect(el.props).toMatchObject({ q: 'abc' });
  });

  test('a search naming one record is redirected to it before the page is drawn', async () => {
    await expect(call(load('search/page'), undefined, { q: '117 hr 3684' })).rejects.toThrow('NEXT_REDIRECT:/bill/117/hr/3684');
  });
});
