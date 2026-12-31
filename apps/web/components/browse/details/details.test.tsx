import { beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, within } from '@congress/test-utils/render';
import * as amendmentHooks from '@congress/core/browse/amendment';
import * as communicationHooks from '@congress/core/browse/communication';
import * as committeeHooks from '@congress/core/browse/committees';
import * as detailHooks from '@congress/core/browse/details';
import * as recordHooks from '@congress/core/browse/records';
import * as senateHooks from '@congress/core/browse/senate';
import { AmendmentView, BoundRecordView, CommitteeView, CommunicationView, CrsView, HearingView, MeetingView, NominationView, PrintView, RecordView, ReportView, RequirementView, TreatyView } from './index';
import { factItems, linkedGroups, linkedItem, withSub } from './recordParts';

jest.mock('@congress/core/browse/amendment', () => ({ useAmendment: jest.fn() }));
jest.mock('@congress/core/browse/communication', () => ({ useCommunication: jest.fn() }));
jest.mock('@congress/core/browse/committees', () => ({
  ...jest.requireActual<object>('@congress/core/browse/committees'),
  useCommittee: jest.fn(),
  useReport: jest.fn(),
  usePrint: jest.fn(),
  useOtherPrints: jest.fn(),
  useMeeting: jest.fn(),
  useHearing: jest.fn(),
  committeeSubList: jest.fn(),
}));
jest.mock('@congress/core/browse/details', () => ({
  ...jest.requireActual<object>('@congress/core/browse/details'),
  useCitedRollCall: jest.fn(),
  useSubList: jest.fn(),
}));
jest.mock('@congress/core/browse/records', () => ({
  ...jest.requireActual<object>('@congress/core/browse/records'),
  useBoundRecord: jest.fn(),
  useCrsReport: jest.fn(),
  useDailyRecord: jest.fn(),
  useRequirement: jest.fn(),
}));
jest.mock('@congress/core/browse/senate', () => ({ useNomination: jest.fn(), useTreaty: jest.fn() }));

const mocks = [
  jest.mocked(amendmentHooks.useAmendment),
  jest.mocked(communicationHooks.useCommunication),
  jest.mocked(committeeHooks.useCommittee),
  jest.mocked(committeeHooks.useReport),
  jest.mocked(committeeHooks.usePrint),
  jest.mocked(committeeHooks.useOtherPrints),
  jest.mocked(committeeHooks.useMeeting),
  jest.mocked(committeeHooks.useHearing),
  jest.mocked(committeeHooks.committeeSubList),
  jest.mocked(detailHooks.useCitedRollCall),
  jest.mocked(detailHooks.useSubList),
  jest.mocked(recordHooks.useBoundRecord),
  jest.mocked(recordHooks.useCrsReport),
  jest.mocked(recordHooks.useDailyRecord),
  jest.mocked(recordHooks.useRequirement),
  jest.mocked(senateHooks.useNomination),
  jest.mocked(senateHooks.useTreaty),
];
beforeEach(() => mocks.forEach((m) => m.mockReset()));

const set = (fn: unknown, value: unknown) => (fn as jest.Mock).mockReturnValue(value);
const ok = { isLoading: false, error: undefined };
const done = { loading: false, error: undefined, data: [] };
const crumbs = [['Home', '/'], ['Here', null]];
const facts = [{ k: 'Type', v: 'Bill' }, { k: 'Sponsor', v: 'Wyden', href: '/member/W000779' }];
const linked = [{ section: 'Related', items: [{ label: 'Item', sub: 'sub', href: '/x' }, { label: 'Plain', href: '/y' }] }];

describe('recordParts', () => {
  test('helpers build labels, groups and facts', () => {
    expect(withSub('A')).toBe('A');
    expect(linkedItem({ label: 'A', sub: 'b', href: '/a' }).href).toBe('/a');
    expect(linkedGroups([{ section: 'S', items: [{ label: 'A', href: '/a' }] }])[0].section).toBe('S');
    expect(factItems([{ k: 'a', v: 'b', href: '/x' }, { k: 'c', v: 'd' }])).toHaveLength(2);
  });
});

describe('AmendmentView', () => {
  const base = (over = {}) => ({
    q: ok,
    name: 'S.Amdt. 1',
    m: {
      a: { latestAction: { actionDate: '2025-01-03', text: 'Agreed to' }, cosponsors: { count: 2 }, amendmentsToAmendment: { count: 1 }, textVersions: { count: 1 }, actions: { count: 1 } },
      target: { href: '/bill/119/hr/1', label: 'H.R. 1', title: 'Big bill' },
      outcome: ['Adopted', 'law'],
      crumbs,
      eyebrow: 'Amendment',
      title: 'S.Amdt. 1',
      site: 'https://www.congress.gov/a',
      facts,
      linked,
      apiPath: 'amendment/119/samdt/1',
      description: 'To change it.',
      ...over,
    },
    actions: done,
    cosponsors: { ...done, data: [{ bioguideId: 'C000001', fullName: 'Rep. Co [D-OR]', party: 'D', state: 'OR' }] },
    amendments: done,
    amendmentItems: [{ key: 'k', href: '/amendment/119/samdt/2', label: 'S.Amdt. 2', text: 'Purpose', latest: 'Latest' }, { key: 'j', href: '/amendment/119/samdt/3', label: 'S.Amdt. 3' }],
    text: { isLoading: false, error: undefined, data: { textVersions: [{ type: 'Text', date: '2025-01-01', formats: [{ type: 'PDF', url: 'https://x.gov/a.pdf' }] }, {}] } },
    refs: [],
  });

  test('a full amendment page', () => {
    set(amendmentHooks.useAmendment, base());
    renderWithStore(<AmendmentView congress={119} type="samdt" number="1" />);
    expect(screen.getByRole('heading', { name: 'S.Amdt. 1' })).toBeInTheDocument();
    expect(screen.getByText('Adopted')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 1' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(screen.getByText(/: Big bill/)).toBeInTheDocument();
    expect(screen.getByText('To change it.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'S.Amdt. 2' })).toBeInTheDocument();
    expect(screen.getByText('Purpose')).toBeInTheDocument();
    expect(screen.getAllByText('Text').length).toBeGreaterThan(0);
  });

  test('a bare amendment: a target with no link, nothing else', () => {
    set(amendmentHooks.useAmendment, base({ a: {}, target: { label: 'H.R. 1' }, outcome: null, site: null, description: '' }));
    renderWithStore(<AmendmentView congress={119} type="samdt" number="1" />);
    expect(screen.queryByRole('link', { name: 'H.R. 1' })).toBeNull();
    expect(screen.queryByText('Description')).toBeNull();
  });

  test('sub-lists with no data yet render empty', () => {
    const b = base();
    set(amendmentHooks.useAmendment, { ...b, cosponsors: { loading: false }, text: { isLoading: false, data: undefined } });
    renderWithStore(<AmendmentView congress={119} type="samdt" number="1" />);
    expect(screen.getByText('Cosponsors')).toBeInTheDocument();
  });

  test('no target and loading', () => {
    set(amendmentHooks.useAmendment, base({ target: null }));
    const { unmount } = renderWithStore(<AmendmentView congress={119} type="samdt" number="1" />);
    expect(screen.queryByText(/Amends/)).toBeNull();
    unmount();
    set(amendmentHooks.useAmendment, { ...base(), q: { isLoading: true }, m: undefined });
    renderWithStore(<AmendmentView congress={119} type="samdt" number="1" />);
    expect(screen.getByText('Loading S.Amdt. 1…')).toBeInTheDocument();
  });
});

describe('CommunicationView', () => {
  const model = (over = {}) => ({ q: ok, m: { crumbs, eyebrow: 'House communication', title: 'EC-1', rulemaking: true, facts, linked, apiPath: 'house-communication/119/ec/1', abstract: 'The abstract.', noAbstract: 'No abstract.', ...over } });
  test('with and without an abstract or rulemaking flag', () => {
    set(communicationHooks.useCommunication, model());
    const { unmount } = renderWithStore(<CommunicationView prefix="house-communication" congress={119} type="ec" number={1} />);
    expect(screen.getByText('The abstract.')).toBeInTheDocument();
    expect(screen.getByText('Rulemaking')).toBeInTheDocument();
    unmount();
    set(communicationHooks.useCommunication, model({ abstract: '', rulemaking: false }));
    renderWithStore(<CommunicationView prefix="senate-communication" congress={119} type="ec" number={1} />);
    expect(screen.getByText('No abstract.')).toBeInTheDocument();
    expect(screen.queryByText('Rulemaking')).toBeNull();
  });
});

describe('committee pages', () => {
  const committeeModel = (over = {}) => ({
    q: ok,
    hrefFor: (t: string, o?: number) => `/committee/house/hsju00?tab=${t}${o ? `&offset=${o}` : ''}`,
    oldestNote: 'Oldest first.',
    empty: 'Nothing published.',
    m: {
      crumbs,
      eyebrow: 'House committee',
      former: true,
      title: 'Judiciary',
      parent: { href: '/committee/house/hsju00', label: 'Judiciary parent' },
      website: 'https://judiciary.house.gov',
      subcommittees: [{ key: 'a', href: '/committee/house/hsju01', label: 'Courts' }, { key: 'b', label: 'No link' }],
      about: { established: '1789', authority: 'House rules', formerNames: [{ name: 'Old name', dates: '1900-1950' }] },
      linked,
      apiPath: 'committee/house/hsju00',
      tab: 'bills',
      tabs: [{ key: 'bills', label: 'Bills', count: 1200 }, { key: 'nominations', label: 'Nominations', count: 2 }],
      ...over,
    },
  });
  const sub = { oldestFirst: false, cfg: { row: () => ({}) }, deps: [], fetchPage: async () => ({ items: [], total: 0 }) };
  const subState = { q: { loading: false }, items: [], details: new Map(), total: 0, pageSize: 50, paged: false };

  test('CommitteeView with tabs, sidebar and tab switching', async () => {
    const user = userEvent.setup();
    set(committeeHooks.useCommittee, committeeModel());
    set(committeeHooks.committeeSubList, sub);
    set(detailHooks.useSubList, { ...subState, paged: true, total: 120 });
    renderWithStore(<CommitteeView chamber="house" code="hsju00" tab="bills" offset={0} />);
    expect(screen.getAllByRole('link', { name: /Next|2/ }).some((a) => /tab=bills&offset=50/.test(a.getAttribute('href') || ''))).toBe(true);
    expect(screen.getByText('Former committee')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Judiciary parent' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Courts' })).toBeInTheDocument();
    expect(screen.getByText('No link')).toBeInTheDocument();
    expect(screen.getByText('Old name')).toBeInTheDocument();
    expect(screen.getByText('Oldest first.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Nominations/ }));
    expect(screen.getByText('Oldest first.')).toBeInTheDocument();
  });

  test('CommitteeView with no tabs, subcommittees or about', () => {
    set(committeeHooks.useCommittee, committeeModel({ former: false, parent: null, subcommittees: [], about: { established: '', authority: '', formerNames: [] }, tab: '', tabs: [], site: null }));
    renderWithStore(<CommitteeView chamber="house" code="hsju00" tab="" offset={0} />);
    expect(screen.getByText('Nothing published.')).toBeInTheDocument();
    expect(screen.queryByText('About')).toBeNull();
  });

  test('CommitteeView about with only one field', () => {
    set(committeeHooks.useCommittee, committeeModel({ about: { established: '', authority: '', formerNames: [{ name: 'X', dates: 'y' }] }, tab: 'nominations' }));
    set(committeeHooks.committeeSubList, sub);
    set(detailHooks.useSubList, subState);
    renderWithStore(<CommitteeView chamber="house" code="hsju00" tab="nominations" offset={0} />);
    expect(screen.queryByText('Established')).toBeNull();
    expect(screen.getByText('Former names')).toBeInTheDocument();
  });

  const text = [{ url: 'https://www.govinfo.gov/a.pdf', type: 'PDF', label: 'PDF' }, { url: 'javascript:x', label: 'bad' }];
  const detail = (over = {}) => ({ crumbs, eyebrow: 'Report', title: 'H. Rept. 1', facts, linked, apiPath: 'x', site: 'https://www.congress.gov/r', conference: true, ...over });

  const reads = [
    { label: 'Read the text', url: 'https://www.govinfo.gov/a.htm' },
    { label: 'Open the PDF', url: 'https://www.govinfo.gov/a.pdf' },
  ];
  const loadedText = { isLoading: false, error: undefined, refetch: jest.fn() };
  const page = (over = {}) => ({
    bandLabel: 'House Report 119-928',
    heading: 'Providing for Consideration of the Bill',
    sentence: 'The Rules Committee filed it on December 9.',
    glance: [
      { label: 'Chamber', value: 'House' },
      { label: 'Committees', value: 'Rules, Ways', links: [{ label: 'Rules', href: '/committee/house/hsru00' }, { label: 'Ways', href: null }] },
    ],
    parts: [],
    linked: [
      { section: 'Associated legislation', items: [{ label: 'H.R. 1', href: '/bill/119/hr/1' }] },
      { section: 'Committees', items: [] },
    ],
    site: 'https://www.congress.gov/r',
    apiPath: 'committee-report/119/hrpt/928',
    ...over,
  });
  const report = (over: object = {}, m: object = {}) =>
    set(committeeHooks.useReport, {
      q: ok,
      m: page(m),
      covers: [
        { key: 'a', label: 'H.Res. 1693', href: '/bill/119/hres/1693' },
        { key: 'b', label: 'H.R. 11270', title: 'Farm Act of 2026', href: '/bill/119/hr/11270' },
        { key: 'c', label: 'Treaty 119-1', href: null },
      ],
      text: loadedText,
      readLinks: reads,
      ...over,
    });
  const headings = () => screen.getAllByRole('heading').map((h) => h.textContent);

  test('ReportView: the band, "Read it", the frames and the source, with no breadcrumbs', () => {
    report();
    const { container } = renderWithStore(<ReportView congress={119} type="hrpt" number={928} />);
    expect(container.firstElementChild).toHaveAttribute('data-band');
    expect(screen.getByText('House Report 119-928')).toBeInTheDocument();
    expect(screen.getByText('The Rules Committee filed it on December 9.')).toBeInTheDocument();
    expect(headings()).toEqual(['Providing for Consideration of the Bill', 'Read it', 'At a glance', 'What it covers']);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/r');
    expect(screen.getByRole('link', { name: 'Read the text' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Open the PDF' })).toHaveAttribute('href', reads[1]!.url);
    expect(screen.getByRole('link', { name: 'Rules' })).toHaveAttribute('href', '/committee/house/hsru00');
    expect(screen.queryByRole('link', { name: 'Ways' })).toBeNull();
    expect(screen.getByRole('link', { name: 'H.R. 11270' })).toHaveAttribute('href', '/bill/119/hr/11270');
    expect(screen.getByText('Farm Act of 2026')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Treaty 119-1' })).toBeNull();
    expect(screen.getByText('api.congress.gov/v3/committee-report/119/hrpt/928')).toBeInTheDocument();
  });

  test('ReportView in parts, with nothing it covers, no facts and no sentence', () => {
    report(
      { covers: [] },
      {
        sentence: '',
        glance: [],
        parts: [
          { key: '1', label: 'Part 1', committees: [{ label: 'Rules', href: '/committee/house/hsru00' }, { label: 'Elsewhere' }], date: 'December 9, 2026' },
          { key: '2', label: 'Part 2', committees: [], date: '' },
        ],
      },
    );
    renderWithStore(<ReportView congress={119} type="hrpt" number={928} />);
    expect(headings()).toEqual(['Providing for Consideration of the Bill', 'Read it', 'Parts']);
    const parts = screen.getAllByRole('listitem');
    expect(parts[0]).toHaveTextContent('Part 1RulesElsewhereDecember 9, 2026');
    expect(parts[1]).toHaveTextContent('Part 2');
  });

  test('"Read it": none published, nothing while loading, and a failure that can be retried', async () => {
    report({ readLinks: [] });
    const none = renderWithStore(<ReportView congress={119} type="hrpt" number={1} />);
    expect(screen.getByText('No text has been published for this record yet.')).toBeInTheDocument();
    none.unmount();
    report({ text: { isLoading: true }, readLinks: [] });
    const loading = renderWithStore(<ReportView congress={119} type="hrpt" number={1} />);
    expect(screen.queryByText('Read it')).toBeNull();
    expect(screen.queryByText(/No text has been published/)).toBeNull();
    loading.unmount();
    const refetch = jest.fn();
    report({ text: { isLoading: false, error: new Error('boom'), refetch }, readLinks: [] });
    renderWithStore(<ReportView congress={119} type="hrpt" number={1} />);
    expect(screen.getByRole('alert')).toHaveTextContent('boom');
    expect(screen.queryByText(/No text has been published/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });

  test('PrintView: "Read it", other prints and what it relates to', () => {
    set(committeeHooks.usePrint, { q: ok, m: page({ bandLabel: 'House Committee Print 119-3', heading: 'Defense Act', sentence: 'Printed for the House' }), text: loadedText, readLinks: reads });
    set(committeeHooks.useOtherPrints, [
      { key: 'house-1', href: '/committee-print/119/house/1', number: 'H. Prt. 119-40', title: 'Another print', meta: 'House print · 119th Congress' },
      { key: 'senate-2', href: '/committee-print/119/senate/2', number: 'Jacket 2', meta: 'Senate print · 119th Congress' },
    ]);
    renderWithStore(<PrintView congress={119} chamber="house" jacket={62660} />);
    expect(headings()).toEqual(['Defense Act', 'Read it', 'Other prints', 'At a glance', 'Related', 'Associated legislation']);
    expect(screen.getByRole('link', { name: 'Another print' })).toHaveAttribute('href', '/committee-print/119/house/1');
    expect(screen.getByRole('link', { name: 'Committee print' })).toHaveAttribute('href', '/committee-print/119/senate/2');
    expect(screen.getByRole('link', { name: 'H.R. 1' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(screen.queryByRole('link', { name: 'Open on congress.gov' })).toBeNull();
    expect(committeeHooks.useOtherPrints).toHaveBeenCalledWith({ congress: 119, jacket: 62660 });
  });

  test('PrintView with no other prints and nothing related leaves both out', () => {
    set(committeeHooks.usePrint, { q: ok, m: page({ sentence: '', linked: [] }), text: loadedText, readLinks: [] });
    set(committeeHooks.useOtherPrints, []);
    renderWithStore(<PrintView congress={119} chamber="house" jacket={1} />);
    expect(screen.queryByText('Other prints')).toBeNull();
    expect(screen.queryByText('Related')).toBeNull();
  });

  test('MeetingView with everything and with nothing', () => {
    const full = detail({ status: { label: 'Rescheduled', tone: 'president' }, videos: [{ url: 'https://www.youtube.com/x', label: 'Video' }], witnesses: [{ name: 'Jane', role: 'Expert' }], docs: [{ url: 'https://x.gov/d', label: '', sub: 'a doc' }, { url: 'https://x.gov/e', label: 'Statement', sub: '' }], hasMain: true });
    set(committeeHooks.useMeeting, { q: ok, m: full });
    const { unmount } = renderWithStore(<MeetingView congress={119} chamber="house" id="1" />);
    expect(screen.getByText('Rescheduled')).toBeInTheDocument();
    expect(screen.getByText('Jane')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Document ↗' })).toBeInTheDocument();
    unmount();
    set(committeeHooks.useMeeting, { q: ok, m: detail({ status: null, videos: [], witnesses: [], docs: [], hasMain: false }) });
    renderWithStore(<MeetingView congress={119} chamber="house" id="1" />);
    expect(screen.getByText('No documents have been published for this record yet.')).toBeInTheDocument();
  });

  test('HearingView shows the transcript', () => {
    set(committeeHooks.useHearing, { q: ok, m: detail({ transcript: text }) });
    renderWithStore(<HearingView congress={119} chamber="house" jacket={1} />);
    expect(screen.getByText('Transcript')).toBeInTheDocument();
  });
});

describe('Senate pages', () => {
  const steps = [{ label: 'Received', done: true, date: 'Jan 1' }, { label: 'Confirmed', done: false, final: true }];
  const nomination = (over = {}) => ({
    q: ok,
    actions: { ...done, loading: false },
    positions: { loading: false },
    nominees: [{ title: 'Judge', sub: 'District', people: [{ name: 'Pat', where: 'OR', vice: 'vice Lee' }] }, { title: 'Other', sub: '', people: [] }],
    refs: [],
    votesTitle: 'Confirmation vote',
    votesNote: null,
    m: { n: { nominees: [{}], actions: { count: 1 } }, crumbs, eyebrow: 'Nomination', status: { label: 'Confirmed', tone: 'law' }, privileged: true, title: 'PN1', site: 'https://www.congress.gov/n', facts, steps, linked, apiPath: 'nomination/119/1' },
    ...over,
  });

  test('NominationView with nominees and actions; without', () => {
    set(senateHooks.useNomination, nomination());
    const { unmount } = renderWithStore(<NominationView congress={119} id="1" />);
    expect(screen.getByText('Privileged')).toBeInTheDocument();
    expect(screen.getByText('Pat')).toBeInTheDocument();
    expect(screen.getByText('Named in the description above.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Nomination progress' })).toBeInTheDocument();
    unmount();
    const n = nomination();
    set(senateHooks.useNomination, { ...n, actions: { ...done, loading: true }, m: { ...n.m, n: {}, privileged: false } });
    renderWithStore(<NominationView congress={119} id="1" />);
    expect(screen.queryByText('Nominees')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Nomination progress' })).toBeNull();
  });

  const treaty = (over = {}) => ({
    q: ok,
    name: 'Treaty Doc. 117-1',
    actions: { ...done, loading: false },
    refs: [],
    votesTitle: 'Ratification vote',
    m: {
      t: { actions: { count: 1 } },
      crumbs,
      eyebrow: 'Treaty',
      status: { label: 'Pending', tone: 'neutral' },
      title: 'A treaty',
      sub: 'subtitle',
      site: 'https://www.congress.gov/t',
      parts: [{ key: 'a', label: 'Part A', href: '/treaty/117/1/A', current: true }, { key: 'b', label: 'Part B', href: '/treaty/117/1/B', current: false }],
      facts,
      steps,
      linked,
      indexTerms: ['Trade', 'Arms'],
      apiPath: 'treaty/117/1',
      formal: 'The formal title.',
      resolution: '<p>Resolved.</p>',
      resolutionLong: true,
      actionsCongress: 117,
      ...over,
    },
  });

  test('TreatyView with parts, index terms and a long resolution that unfolds', async () => {
    const user = userEvent.setup();
    set(senateHooks.useTreaty, treaty());
    renderWithStore(<TreatyView congress={117} number={1} />);
    expect(screen.getByText('This treaty was split into parts:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Part A' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Trade')).toBeInTheDocument();
    expect(screen.getByText('The formal title.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getByRole('button', { name: 'Show less' })).toBeInTheDocument();
  });

  test('TreatyView without parts, terms, formal title or resolution', () => {
    const t = treaty();
    set(senateHooks.useTreaty, { ...t, actions: { ...done, loading: true }, m: { ...t.m, t: {}, parts: [], indexTerms: [], formal: '', resolution: '', resolutionLong: false } });
    renderWithStore(<TreatyView congress={117} number={1} suffix="A" />);
    expect(screen.queryByText('Index terms')).toBeNull();
    expect(screen.queryByText('Resolution of ratification')).toBeNull();
  });

  test('a short resolution has no fold button', () => {
    const t = treaty();
    set(senateHooks.useTreaty, { ...t, m: { ...t.m, resolutionLong: false } });
    renderWithStore(<TreatyView congress={117} number={1} />);
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
  });
});

describe('Record pages', () => {
  const comms = { oldestFirst: false, cfg: { row: () => ({}) }, deps: [], empty: 'None', fetchPage: async () => ({ items: [], total: 0 }), hrefFor: (o: number) => `/x?o=${o}` };

  test('RequirementView active and inactive', () => {
    set(detailHooks.useSubList, { q: { loading: false }, items: [], details: new Map(), total: 0, pageSize: 50, paged: false });
    const m = { crumbs, eyebrow: 'Requirement', active: true, title: 'Req 1', facts, apiPath: 'house-requirement/1' };
    set(recordHooks.useRequirement, { q: ok, m, comms });
    const { unmount } = renderWithStore(<RequirementView number={1} offset={0} />);
    expect(screen.getByText('Active')).toBeInTheDocument();
    unmount();
    set(recordHooks.useRequirement, { q: ok, m: { ...m, active: false }, comms });
    renderWithStore(<RequirementView number={1} offset={0} />);
    expect(screen.getByText('Inactive')).toBeInTheDocument();
  });

  const crs = (over = {}) => ({ crumbs, eyebrow: 'CRS', status: 'Active', title: 'A report', facts, linked, apiPath: 'crsreport/R1', formats: [{ url: 'https://www.congress.gov/crs.pdf', label: 'PDF' }], summary: '<p>Sum</p>', summaryHtml: true, topics: ['Tax'], nothing: false, ...over });
  test('CrsView variations', () => {
    set(recordHooks.useCrsReport, { q: ok, m: crs() });
    const { unmount } = renderWithStore(<CrsView id="R1" />);
    expect(screen.getByText('Summary')).toBeInTheDocument();
    expect(screen.getByText('Tax')).toBeInTheDocument();
    unmount();
    set(recordHooks.useCrsReport, { q: ok, m: crs({ summaryHtml: false, summary: 'Plain summary', status: '' }) });
    const r2 = renderWithStore(<CrsView id="R1" />);
    expect(screen.getByText('Plain summary')).toBeInTheDocument();
    r2.unmount();
    set(recordHooks.useCrsReport, { q: ok, m: crs({ formats: [], summary: '', topics: [], nothing: true }) });
    renderWithStore(<CrsView id="R1" />);
    expect(screen.getByText('No documents have been published for this record yet.')).toBeInTheDocument();
  });

  const card = (over = {}) => ({ key: 'senate', name: 'Senate', range: 'S1-S10', pages: 10, share: 1, color: 'red', pdf: [{ url: 'https://x.gov/p.pdf', label: 'PDF' }], text: [{ url: 'https://x.gov/t', label: 'Text' }], ...over });
  const daily = (over = {}) => ({
    q: ok,
    m: { crumbs, eyebrow: 'Record', title: 'Issue 1', sub: 'sub', prevHref: '/record/170/1', nextHref: '/record/170/3', fullPdf: 'https://x.gov/full.pdf', entire: [{ url: 'https://x.gov/e', label: 'Entire' }], sections: [card(), card({ key: null, name: 'Other', pages: 0, pdf: [], text: [] }), card({ key: 'house', name: 'House', pages: 1 })], congress: 119, r: { issueDate: '2025-01-03' }, apiPath: 'daily-congressional-record/170/2' },
    articles: { loading: false, error: undefined },
    present: ['senate', 'house'],
    setSection: jest.fn(),
    section: 'senate',
    sectionOptions: [['senate', 'Senate'], ['house', 'House']],
    hasArticles: true,
    filter: '',
    setFilter: jest.fn(),
    count: '2 articles',
    groups: [{ name: 'Senate', rows: [{ title: 'Article about H.R. 1', pages: 'S1', links: [{ url: 'https://x.gov/a', label: 'PDF' }] }] }],
    empty: 'No articles.',
    ...over,
  });

  test('RecordView lists articles and switches sections', async () => {
    const user = userEvent.setup();
    const v = daily();
    set(recordHooks.useDailyRecord, v);
    renderWithStore(<RecordView volume={170} issue={2} />);
    expect(screen.getByRole('link', { name: 'Previous issue' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next issue' })).toBeInTheDocument();
    expect(screen.getByText('1 page', { exact: false })).toBeInTheDocument();
    await user.click(within(screen.getByRole('region', { name: 'Sections' })).getAllByRole('link', { name: 'Articles' })[0]);
    expect(v.setSection).toHaveBeenCalledWith('senate');
    await user.click(screen.getByRole('radio', { name: 'House' }));
    expect(v.setSection).toHaveBeenCalledWith('house');
    await user.type(screen.getByRole('searchbox'), 'x');
    expect(v.setFilter).toHaveBeenCalled();
  });

  test('RecordView loading, error, empty and bare header', () => {
    const bare = daily();
    set(recordHooks.useDailyRecord, daily({ articles: { loading: true }, present: ['senate'], hasArticles: false, m: { ...bare.m, prevHref: null, nextHref: null, entire: [], sections: [] } }));
    const { rerender } = renderWithStore(<RecordView volume={170} issue={2} />);
    expect(screen.queryByRole('link', { name: 'Previous issue' })).toBeNull();
    set(recordHooks.useDailyRecord, daily({ articles: { loading: false, error: 'bad' } }));
    rerender(<RecordView volume={170} issue={2} />);
    expect(screen.getByText(/bad/)).toBeInTheDocument();
    set(recordHooks.useDailyRecord, daily({ groups: [] }));
    rerender(<RecordView volume={170} issue={2} />);
    expect(screen.getByText('No articles.')).toBeInTheDocument();
  });

  test('BoundRecordView with and without sections', () => {
    const m = { crumbs, eyebrow: 'Bound', title: 'Bound Record', sub: 's', sections: [card()], empty: 'None bound.', apiPath: 'bound-congressional-record/2020/1/1' };
    set(recordHooks.useBoundRecord, { q: ok, m });
    const { unmount } = renderWithStore(<BoundRecordView year={2020} month={1} day={1} />);
    expect(screen.getByText('Senate')).toBeInTheDocument();
    unmount();
    set(recordHooks.useBoundRecord, { q: ok, m: { ...m, sections: [] } });
    renderWithStore(<BoundRecordView year={2020} month={1} day={1} />);
    expect(screen.getByText('None bound.')).toBeInTheDocument();
  });
});
