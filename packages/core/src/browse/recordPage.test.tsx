import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { PN11_22, PN1272_16 } from '../sentences.senate.examples';
import { useAmendment } from './amendment';
import { citedVote, factDate, pageFacts, pageHistory, stepDate } from './recordPage';
import { positionText, useNomination, useTreaty } from './senate';

// `page` of useNomination, useTreaty and useAmendment (CR-133).

let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 31, 12)));
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' ')) as T;
const texts = (facts: { label: string; values: { text: string }[] }[]) => facts.map((f) => [f.label, f.values.map((v) => v.text).join('; ')]);

describe('recordPage', () => {
  test('facts leave out empty rows', () => {
    expect(pageFacts([['A', 'x', '/a'], ['B', ''], ['C', 0], ['D', []], ['E', [{ text: 'e', href: null }]], ['F', false]])).toEqual([
      { label: 'A', values: [{ text: 'x', href: '/a' }] },
      { label: 'E', values: [{ text: 'e' }] },
    ]);
  });

  test('dates, cited votes and history entries', () => {
    const now = new Date('2026-12-31T12:00:00Z');
    expect(factDate('2026-09-14T04:00:00Z')).toBe('September 14, 2026');
    expect(factDate(undefined)).toBe('');
    expect(plain(stepDate('2025-09-14', now))).toBe('September 14, 2025');
    expect(stepDate(undefined, now)).toBeUndefined();
    expect(citedVote(undefined, '2026-01-01')).toBeUndefined();
    expect(citedVote(5, undefined)).toBeUndefined();
    expect(citedVote(5, '2027-01-05')).toMatchObject({ congress: 120, session: 1, roll: 5 });
    expect(pageHistory(undefined, () => null)).toEqual([]);
    expect(pageHistory([{}, { actionDate: '2026-01-02', text: 'Skipped' }, {}], (a) => (a.text ? null : { text: 'x', plain: false }))).toEqual([{ key: '1', date: '', text: 'x' }]);
  });

  test.each([
    ['Jane Roe, of Ohio, to be Ambassador to Chile, vice John Doe, resigned.', 'Ambassador to Chile, replacing John Doe, who resigned.'],
    ['Jane Roe, of Ohio, to be a Judge, vice John Doe, deceased.', 'A Judge, replacing John Doe, who died.'],
    ['Jane Roe, of Ohio, to be a Judge, vice John Doe, term expired.', 'A Judge, replacing John Doe, whose term expired.'],
    ['Jane Roe, of the District of Columbia, to be a Judge.', 'A Judge.'],
  ])('the position: %s', (text, want) => expect(positionText(text)).toBe(want));

  test.each([
    'Jane Roe, of Ohio, to be a Judge for a term of four years, vice John Doe.',
    'Jane Roe, of Ohio, to be a Judge, vice John Doe, elevated.',
    'Jane Roe, of Ohio, to be a Judge. (Reappointment)',
    'Jane Roe, of Ohio, and John Doe, of Iowa, to be Members of the Board.',
    'Jane Roe, to be a Judge.',
    'Two nominations for the Army.',
  ])('keeps the official description: %s', (text) => expect(positionText(` ${text} `)).toBe(text));
});

const N = '/api/cg/nomination/119/1272-16';
const person = { firstName: 'Zachary', middleName: 'Paul', lastName: 'West', state: 'OK' };
const nom = (over: object = {}) => ({
  [N]: {
    body: {
      nomination: {
        citation: 'PN1272-16',
        description: 'Zachary Paul West, of Oklahoma, to be United States District Judge for the Eastern District of Oklahoma, vice Ronald A. White, retired.',
        receivedDate: '2026-09-14',
        latestAction: PN1272_16[0],
        nominationType: { isCivilian: true },
        nominees: [{ ordinal: 1, positionTitle: 'United States District Judge', organization: 'The Judiciary', nomineeCount: 1 }],
        actions: { count: 3 },
        committees: { count: 1 },
        ...over,
      },
    },
  },
  [`${N}/actions`]: { body: { actions: PN1272_16 } },
  [`${N}/committees`]: { body: { committees: [{ name: 'Committee on the Judiciary' }] } },
  [`${N}/hearings`]: { body: {} },
  [`${N}/1`]: { body: { nominees: [person] } },
});

async function nomPage(routes: Record<string, object>) {
  stub = stubFetch(routes as Parameters<typeof stubFetch>[0]);
  const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-16' }));
  await waitFor(() => expect(result.current.page?.history.length).toBeGreaterThan(0));
  await waitFor(() => expect(stub.calls.length).toBeGreaterThanOrEqual(Object.keys(routes).length - 1));
  return result;
}

describe('useNomination page', () => {
  test('PN1272-16, confirmed', async () => {
    const result = await nomPage(nom());
    await waitFor(() => expect(result.current.page?.title).toBe('Zachary Paul West'));
    await waitFor(() => expect(texts(result.current.page!.facts).some(([k]) => k === 'Referred to')).toBe(true));
    const page = plain(result.current.page!);
    expect(page.number).toBe('Nomination PN1272-16');
    expect(page.status).toBe('Confirmed 51 to 46 on December 10.');
    expect(page.position).toBe('United States District Judge for the Eastern District of Oklahoma, replacing Ronald A. White, who retired.');
    expect(page.showNominees).toBe(true);
    expect(page.steps).toEqual([
      { label: 'Received', date: 'September 14', done: true },
      { label: 'Debate limited', date: 'December 8', done: true },
      { label: 'Confirmed', date: 'December 10', done: true },
    ]);
    expect(page.history.map((h) => [h.date, h.text, h.vote?.label])).toEqual([
      ['Dec 10, 2026', 'Confirmed by a yea-nay vote, 51 to 46.', 'Senate vote 301'],
      ['Dec 8, 2026', 'Agreed to limit debate, 53 to 44.', 'Senate vote 297'],
      ['Sep 14, 2026', 'Received in the Senate and sent to the Committee on the Judiciary.', undefined],
    ]);
    expect(page.history[0]?.official).toBe(PN1272_16[0]?.text);
    expect(page.history[0]?.vote?.href).toBe('/vote/senate/119/2/301');
    expect(texts(page.facts)).toEqual([
      ['Organization', 'The Judiciary'],
      ['Received', 'September 14, 2026'],
      ['Result', 'Confirmed'],
      ['Type', 'Civilian'],
      ['Congress', '119th'],
      ['Referred to', 'Committee on the Judiciary'],
      ['Latest action', factDate(PN1272_16[0]?.actionDate)],
    ]);
    expect(page.more).toEqual({ label: 'All nominations', href: '/browse/nominations' });
  });

  test('several nominees: the shared position titles the page and all are listed', async () => {
    const many = [{ ordinal: 1, positionTitle: 'Member', organization: 'Board', nomineeCount: 2 }];
    const result = await nomPage({ ...nom({ nominees: many, description: 'Two members.' }), [`${N}/1`]: { body: { nominees: [{ lastName: 'A' }, { lastName: 'B' }] } } });
    await waitFor(() => expect(result.current.nominees[0]?.people).toHaveLength(2));
    expect(result.current.page).toMatchObject({ title: 'Member', showNominees: true, position: 'Two members.' });
  });

  test.each([
    [[{ positionTitle: 'A', organization: 'Army' }, { positionTitle: 'B', organization: 'Army' }], 'Army'],
    [[{ positionTitle: 'A', organization: 'Army' }, { positionTitle: 'B', organization: 'Navy' }], 'PN1272-16'],
  ])('a title when the positions differ: %j', async (nominees, title) => {
    const result = await nomPage({ ...nom({ nominees }), [`${N}/1`]: { body: { nominees: [] } }, [`${N}/2`]: { body: { nominees: [] } } });
    expect(result.current.page).toMatchObject({ title, showNominees: false });
  });

  test('one nominee with no count, and undated or wordless actions', async () => {
    const actions = [{ text: 'Placed on Senate Executive Calendar.' }, { actionDate: '2026-12-01' }, { text: 'Considered by Senate.' }, { actionDate: '2026-11-01' }, {}];
    const result = await nomPage({ ...nom({ nominees: [{ ordinal: 1 }] }), [`${N}/actions`]: { body: { actions } }, [`${N}/1`]: { body: { nominees: [{ firstName: 'Ann', lastName: 'Lee' }] } } });
    await waitFor(() => expect(result.current.page?.title).toBe('Ann Lee'));
    expect(result.current.page).toMatchObject({ showNominees: false });
    expect(result.current.page?.steps.at(-1)).toMatchObject({ label: 'Confirmed', done: false });
  });

  test.each([[{ effectiveDate: '2026-12-01' }], [{ predecessorName: 'John Doe' }]])('a nominee with more to say is listed: %j', async (extra) => {
    const result = await nomPage({ ...nom(), [`${N}/1`]: { body: { nominees: [{ lastName: 'Lee', ...extra }] } } });
    await waitFor(() => expect(result.current.page?.showNominees).toBe(true));
  });

  test('a sparse record', async () => {
    stub = stubFetch({ [N]: { body: { nomination: { number: 1272, nominationType: { isMilitary: true } } } }, [`${N}/hearings`]: { body: {} } });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-16' }));
    expect(result.current.page).toBeUndefined();
    await waitFor(() => expect(result.current.page).toBeTruthy());
    expect(result.current.page).toEqual({
      number: 'Nomination PN1272-16',
      title: 'PN1272-16',
      status: undefined,
      steps: [{ label: 'Received', date: undefined, done: true }, { label: 'Confirmed', date: undefined, done: false }],
      position: undefined,
      showNominees: false,
      history: [],
      facts: [
        { label: 'Type', values: [{ text: 'Military' }] },
        { label: 'Congress', values: [{ text: '119th' }] },
      ],
      more: { label: 'All nominations', href: '/browse/nominations' },
    });
  });

  test('withdrawn: the step stops there, after the hearing and report it had', async () => {
    const actions = [
      { actionDate: '2026-12-01', text: 'Received message of withdrawal of nomination from the President.' },
      { actionDate: '2026-11-01', text: 'Committee on the Judiciary. Ordered to be reported favorably.' },
      { actionDate: '2026-10-01', text: 'Committee on the Judiciary. Hearings held.' },
    ];
    const result = await nomPage({ ...nom(), [`${N}/actions`]: { body: { actions } } });
    expect(result.current.page?.steps.map((s) => [s.label, s.done, !!s.halted])).toEqual([
      ['Received', true, false],
      ['Hearing', true, false],
      ['Reported', true, false],
      ['Withdrawn', true, true],
    ]);
  });

  test('a confirmation the Senate takes up again is no longer a done step', async () => {
    const actions = [{ actionDate: '2026-12-11', text: 'Motion to reconsider the vote agreed to in Senate by Voice Vote.' }, ...PN1272_16];
    const result = await nomPage({ ...nom(), [`${N}/actions`]: { body: { actions } } });
    expect(result.current.page?.steps.at(-1)).toMatchObject({ label: 'Confirmed', done: false });
    // A tabled motion to reconsider changes nothing.
    stub.restore();
    const again = await nomPage({ ...nom(), [`${N}/actions`]: { body: { actions: PN11_22 } } });
    expect(again.current.page?.steps.at(-1)).toMatchObject({ label: 'Confirmed', done: true });
  });
});

const T = '/api/cg/treaty/119/2';
const referral = { actionDate: '2026-09-14', text: 'Received in the Senate and referred to the Committee on Foreign Relations by unanimous consent removing the injunction of secrecy.' };
const reportedLine = { actionDate: '2026-10-01', text: 'Reported by Senator Risch, Committee on Foreign Relations, without printed report.' };
const approvedLine = { actionDate: '2026-11-01', text: 'Resolution of advice and consent to ratification agreed to in Senate by Yea-Nay Vote. 91 - 2. Record Vote Number: 172.' };
const record = (over: object = {}) => ({
  titles: [
    { titleType: 'Treaty - Formal Title', title: 'The Convention between the two governments.' },
    { titleType: 'Treaty - Short Title', title: 'Tax Convention with Croatia and Protocol' },
  ],
  transmittedDate: '2026-09-14T00:00:00Z',
  topic: 'Taxation',
  countriesParties: [{ name: 'Croatia' }],
  congressReceived: 119,
  actions: { count: 1 },
  ...over,
});
const tRoutes = (over: object = {}, actions: object[] = [referral], path = T) => ({
  [path]: { body: { treaty: [record(over)] } },
  [`${path}/actions`]: { body: { actions } },
  [`${T}/committees`]: { body: {} },
});

async function treatyPage(routes: ReturnType<typeof tRoutes>, args = { congress: 119, number: 2 } as { congress: number; number: number; suffix?: string }) {
  stub = stubFetch(routes);
  const { result } = renderHookWithStore(() => useTreaty(args));
  await waitFor(() => expect(result.current.page?.history.length).toBeGreaterThan(0));
  return result;
}

describe('useTreaty page', () => {
  test('treaty 119-2, sent and waiting', async () => {
    const result = await treatyPage(tRoutes());
    const page = plain(result.current.page!);
    expect(page.number).toBe('Treaty Document 119-2');
    expect(page.title).toBe('Tax Convention with Croatia and Protocol');
    expect(page.status).toBe('Sent to the Senate on September 14.');
    expect(page.steps).toEqual([
      { label: 'Transmitted', date: 'September 14', done: true },
      { label: 'Reported', done: false },
      { label: 'Approved', done: false },
    ]);
    expect(texts(page.facts)).toEqual([
      ['Party', 'Croatia'],
      ['Topic', 'Taxation'],
      ['Congress', '119th'],
      ['Transmitted', 'September 14, 2026'],
    ]);
    expect(page.more).toEqual({ label: 'All treaties', href: '/browse/treaties' });
  });

  test('approved and in force', async () => {
    const result = await treatyPage(tRoutes({ inForceDate: '2026-12-01', congressConsidered: 119, oldNumberDisplayName: 'Ex. A' }, [approvedLine, reportedLine, referral]));
    const page = plain(result.current.page!);
    expect(page.status).toBe('In force since December 1.');
    expect(page.steps.map((s) => [s.label, s.date, s.done])).toEqual([
      ['Transmitted', 'September 14', true],
      ['Reported', 'October 1', true],
      ['Approved', 'November 1', true],
      ['In force', 'December 1', true],
    ]);
    expect(page.history[0]?.vote).toEqual({ label: 'Senate vote 172', href: '/vote/senate/119/2/172' });
    expect(texts(page.facts).slice(3)).toEqual([
      ['Result', 'In force'],
      ['Transmitted', 'September 14, 2026'],
      ['Considered in', '119th Congress'],
      ['In force', 'December 1, 2026'],
      ['Former number', 'Ex. A'],
    ]);
  });

  test('approved with no report or in-force date on record', async () => {
    const result = await treatyPage(tRoutes({}, [approvedLine, referral]));
    expect(result.current.page?.steps.map((s) => s.label)).toEqual(['Transmitted', 'Approved']);
    expect(texts(result.current.page!.facts).map(([k]) => k)).not.toContain('In force');
  });

  test.each([
    ['Returned to the President.', 'Returned'],
    ['Treaty Withdrawn.', 'Withdrawn'],
    ['Received message of withdrawal of the treaty from the President.', 'Withdrawn'],
  ])('%s stops the line', async (text, label) => {
    const result = await treatyPage(tRoutes({}, [{ actionDate: '2026-12-01', text }, reportedLine, referral]));
    expect(result.current.page?.steps.map((s) => [s.label, !!s.halted])).toEqual([['Transmitted', false], ['Reported', false], [label, true]]);
    expect(texts(result.current.page!.facts)).toContainEqual(['Result', label]);
  });

  test('a part owns its title and history', async () => {
    const actions = [{ actionDate: '2014-02-26', text: 'Referred to the Committee on Foreign Relations.' }];
    const result = await treatyPage(
      {
        ...tRoutes({ titles: [{ titleType: 'Short Title', title: 'Part B title' }] }, actions, '/api/cg/treaty/114/13/B'),
        '/api/cg/treaty/114/13': { body: { treaty: [record({ parts: { urls: [] } })] } },
        '/api/cg/treaty/114/13/committees': { body: {} },
      },
      { congress: 114, number: 13, suffix: 'B' },
    );
    expect(result.current.page).toMatchObject({ number: 'Treaty Document 114-13B', title: 'Part B title' });
    expect(result.current.page?.history).toHaveLength(1);
  });

  test('a sparse record says nothing it was not told', async () => {
    stub = stubFetch({ '/api/cg/treaty/116/3': { body: { treaty: [{}] } }, '/api/cg/treaty/116/3/committees': { body: {} } });
    const { result } = renderHookWithStore(() => useTreaty({ congress: 116, number: 3 }));
    await waitFor(() => expect(result.current.page).toBeTruthy());
    expect(result.current.page).toEqual({
      number: 'Treaty Document 116-3',
      title: 'Treaty Doc. 116-3',
      status: undefined,
      steps: [{ label: 'Transmitted', date: undefined, done: true }, { label: 'Reported', date: undefined, done: false }, { label: 'Approved', date: undefined, done: false }],
      history: [],
      facts: [{ label: 'Congress', values: [{ text: '116th' }] }],
      more: { label: 'All treaties', href: '/browse/treaties' },
    });
  });
});

const A = '/api/cg/amendment/119/samdt/2849';
const vote = { chamber: 'Senate', congress: 119, sessionNumber: 1, rollNumber: 369 };
const failed = { actionDate: '2025-07-01', text: 'Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 369.' };
const sa = (over: object = {}) => ({
  amendment: {
    purpose: 'To strike a provision.',
    description: 'To strike a provision.',
    chamber: 'Senate',
    proposedDate: '2025-07-01T04:00:00Z',
    submittedDate: '2025-07-01T04:00:00Z',
    sponsors: [{ fullName: 'Sen. Klobuchar, Amy [D-MN]', bioguideId: 'K000367' }],
    cosponsors: { count: 1 },
    amendedBill: { congress: 119, type: 'HR', number: '1' },
    amendedAmendment: { congress: 119, type: 'SAMDT', number: '2848' },
    actions: { count: 4 },
    latestAction: failed,
    ...over,
  },
});
const aRoutes = (actions: object[], over: object = {}) => ({ [A]: { body: sa(over) }, [`${A}/actions`]: { body: { actions } } });
async function amdtPage(routes: ReturnType<typeof aRoutes>) {
  stub = stubFetch(routes);
  const { result } = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SAMDT', number: '2849' }));
  await waitFor(() => expect(result.current.page?.history.length).toBeGreaterThan(0));
  return result;
}

describe('useAmendment page', () => {
  const actions = [
    { actionDate: '2025-07-01', text: `Senate amendment not agreed to: ${failed.text}` },
    { ...failed, recordedVotes: [vote] },
    { actionDate: '2025-07-01', text: `Roll call votes on amendments in Senate: ${failed.text}` },
    { actionDate: '2025-07-01', text: 'Amendment SA 2849 proposed by Senator Klobuchar to Amendment SA 2848. (consideration: CR S3000)' },
    { actionDate: '2025-07-01', text: 'Senate amendment proposed (on the floor): Amendment SA 2849 proposed by Senator Klobuchar to Amendment SA 2848.(consideration: CR S3000)' },
  ];

  test('Senate amendment 2849', async () => {
    const result = await amdtPage(aRoutes(actions));
    const page = plain(result.current.page!);
    expect(page.number).toBe('Senate amendment 2849');
    expect(page.title).toBe('Amendment to H.R. 1');
    expect(page.status).toBe('The Senate rejected it 45 to 55 on July 1, 2025.');
    expect(page.would).toEqual(['To strike a provision.']);
    expect(page.vote).toMatchObject({ chamber: 'Senate', roll: 369, session: 1 });
    expect(page.otherVotes).toEqual([]);
    expect(page.voteNote).toBeUndefined();
    expect(page.history[0]).toMatchObject({ date: 'Jul 1, 2025', text: 'Not agreed to in the Senate by a yea-nay vote, 45 to 55.', official: failed.text, vote: { label: 'Senate vote 369', href: '/vote/senate/119/1/369' } });
    // The offering line is listed once, in its bare official words.
    expect(page.history.slice(1)).toEqual([{ key: '1', date: 'Jul 1, 2025', isoDate: '2025-07-01', text: actions[3]!.text }]);
    expect(page.facts[0]).toEqual({ label: 'Amends', values: [{ text: 'S.Amdt. 2848', href: '/amendment/119/samdt/2848' }, { text: 'H.R. 1', href: '/bill/119/hr/1' }] });
    expect(texts(page.facts).slice(1)).toEqual([
      ['Chamber', 'Senate'],
      ['Congress', '119th'],
      ['Result', 'Not agreed to'],
      ['Sponsor', 'Sen. Klobuchar, Amy [D-MN]'],
      ['Submitted', 'July 1, 2025'],
      ['Proposed', 'July 1, 2025'],
      ['Cosponsors', '1'],
    ]);
    expect(page.more).toEqual({ label: 'The bill’s amendments', href: '/bill/119/hr/1' });
  });

  test('a tabled one says the vote was on the motion to table', async () => {
    const tabled = { actionDate: '2025-07-01', text: 'Motion to table amendment SA 2849 agreed to in Senate by Yea-Nay Vote. 60 - 39. Record Vote Number: 369.', recordedVotes: [vote] };
    const result = await amdtPage(aRoutes([tabled], { latestAction: tabled }));
    expect(result.current.page?.voteNote).toBe('The vote was on a motion to table it: a Yes was a vote to set it aside.');
  });

  test('a vote only the text cites, and another recorded vote', async () => {
    const other = { actionDate: '2025-06-30', text: 'Motion to waive all applicable budgetary discipline rejected.', recordedVotes: [{ chamber: 'Senate', sessionNumber: 1, rollNumber: 300 }] };
    const result = await amdtPage(aRoutes([other, failed], { purpose: undefined, description: 'Only a description.' }));
    expect(result.current.page?.vote).toMatchObject({ roll: 369, congress: 119, session: 1 });
    expect(result.current.page?.otherVotes.map((v) => v.roll)).toEqual([300]);
    expect(result.current.page?.would).toEqual(['Only a description.']);
  });

  test('a House vote on the deciding action, a differing description, a treaty target', async () => {
    const house = { actionDate: '2025-07-01', text: 'On agreeing to the amendment Agreed to by recorded vote: 220 - 200 (Roll no. 5).', recordedVotes: [{ chamber: 'House', sessionNumber: 1, rollNumber: 5 }] };
    const result = await amdtPage(aRoutes([house], { description: 'More words.', amendedBill: undefined, amendedAmendment: undefined, amendedTreaty: { congress: 118, treatyNumber: 9 }, sponsors: undefined, chamber: undefined }));
    expect(result.current.page).toMatchObject({ title: 'Amendment to Treaty Doc. 118-9', vote: { chamber: 'House', congress: 119, roll: 5 }, would: ['To strike a provision.', 'More words.'], more: { label: 'All amendments', href: '/browse/amendments' } });
  });

  test('an undecided amendment to an amendment shows no vote', async () => {
    const result = await amdtPage(aRoutes([actions[3]!], { amendedBill: undefined, latestAction: undefined }));
    expect(result.current.page).toMatchObject({ title: 'Amendment to S.Amdt. 2848', status: expect.stringContaining('Proposed on') });
    expect(result.current.page?.vote).toBeUndefined();
  });

  test('actions with no date or text, and copies on their own', async () => {
    const lone = { text: 'Senate amendment proposed (on the floor): Amendment SA 2849 proposed by Senator Klobuchar.' };
    const result = await amdtPage(aRoutes([{}, lone, { text: 'Senate amendment submitted' }, {}], { latestAction: undefined }));
    expect(result.current.page?.history.map((h) => [h.date, h.text])).toEqual([['', lone.text], ['', 'Senate amendment submitted']]);
  });

  test('a sparse record, House and supplemental', async () => {
    stub = stubFetch({
      '/api/cg/amendment/119/hamdt/4': { body: { amendment: {} } },
      '/api/cg/amendment/119/suamdt/3': { body: { amendment: {} } },
    });
    const h = renderHookWithStore(() => useAmendment({ congress: 119, type: 'HAMDT', number: '4' }));
    await waitFor(() => expect(h.result.current.page).toBeTruthy());
    expect(h.result.current.page).toMatchObject({ number: 'House amendment 4', title: 'H.Amdt. 4', would: [], history: [], facts: [{ label: 'Congress', values: [{ text: '119th' }] }] });
    expect(h.result.current.page?.status).toBeUndefined();
    const s = renderHookWithStore(() => useAmendment({ congress: 119, type: 'SUAMDT', number: '3' }));
    await waitFor(() => expect(s.result.current.page).toBeTruthy());
    expect(s.result.current.page?.number).toBe(s.result.current.name);
  });
});
