import { beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/navigation';
import { act, renderWithStore, screen, within } from '@congress/test-utils/render';
import * as amendmentHooks from '@congress/core/browse/amendment';
import * as communicationHooks from '@congress/core/browse/communication';
import * as committeeHooks from '@congress/core/browse/committees';
import * as detailHooks from '@congress/core/browse/details';
import * as recordHooks from '@congress/core/browse/records';
import { AmendmentView, BoundRecordView, CommitteeView, CommunicationView, CrsView, HearingView, MeetingView, PrintView, RecordView, ReportView, RequirementView } from './index';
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
  const page = (over = {}) => ({
    number: 'House communication EC-1',
    title: 'A report',
    status: 'From Dept. Received December 10.',
    text: 'The official text.',
    noText: 'No abstract.',
    facts: [{ label: 'Chamber', values: [{ text: 'House' }] }],
    requirements: [{ label: 'Requirement 8', href: '/house-requirement/8' }],
    documents: ['H. Doc. 1'],
    more: { label: 'All House communications', href: '/browse/house-communications' },
    ...over,
  });
  const model = (over = {}) => ({ q: ok, m: { apiPath: 'house-communication/119/ec/1' }, page: page(), sameDay: [], record: null, ...over });
  const view = () => renderWithStore(<CommunicationView prefix="house-communication" congress={119} type="ec" number={1} />);

  test('the band, the official text, the records and the frames', () => {
    set(
      communicationHooks.useCommunication,
      model({ sameDay: [{ key: '2', number: 'EC-2', title: 'Another', href: '/house-communication/119/ec/2' }], record: { label: 'December 10 issue', href: '/daily-congressional-record/172/190' } }),
    );
    view();
    expect(screen.getByRole('heading', { level: 1, name: 'A report' })).toBeInTheDocument();
    expect(screen.getByText('House communication EC-1')).toBeInTheDocument();
    expect(screen.getByText('From Dept. Received December 10.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy link/i })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      expect.arrayContaining(['What it says', 'Reporting requirement', 'House documents', 'Received the same day', 'At a glance', 'In the Record']),
    );
    expect(screen.getByText('The official text.')).toBeInTheDocument();
    expect(screen.getByText('H. Doc. 1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Requirement 8' })).toHaveAttribute('href', '/house-requirement/8');
    expect(screen.getByRole('link', { name: 'Another' })).toHaveAttribute('href', '/house-communication/119/ec/2');
    expect(screen.getByRole('link', { name: 'December 10 issue' })).toHaveAttribute('href', '/daily-congressional-record/172/190');
    expect(screen.getByRole('link', { name: 'All House communications' })).toHaveAttribute('href', '/browse/house-communications');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  test('with no text and nothing else to show, the other sections are left out', () => {
    set(communicationHooks.useCommunication, model({ page: page({ text: null, status: undefined, requirements: [], documents: [] }) }));
    view();
    expect(screen.getByText('No abstract.')).toBeInTheDocument();
    for (const name of ['Reporting requirement', 'House documents', 'Received the same day', 'In the Record']) expect(screen.queryByRole('heading', { name })).toBeNull();
  });

  test('loading, then not found', () => {
    set(communicationHooks.useCommunication, model({ q: { isLoading: true }, m: undefined, page: undefined }));
    const { unmount } = view();
    expect(screen.getByText('Loading communication…')).toBeInTheDocument();
    unmount();
    set(communicationHooks.useCommunication, model({ m: undefined, page: undefined }));
    view();
    expect(screen.getByText('Communication not found.')).toBeInTheDocument();
  });
});

describe('committee pages', () => {
  const headings = () => screen.getAllByRole('heading').map((h) => h.textContent);
  const committeeModel = (over = {}) => ({
    q: ok,
    hrefFor: (t: string, o?: number) => `/committee/house/hsju00?tab=${t}${o ? `&offset=${o}` : ''}`,
    empty: 'Nothing published.',
    m: {
      bandLabel: 'House committee',
      title: 'Judiciary',
      sentence: 'A former standing committee.',
      parent: { href: '/committee/house/hsju00', label: 'Judiciary parent' },
      counts: [
        { key: 'bills', label: 'Bills referred', count: 1200 },
        { key: 'nominations', label: 'Nominations', count: 2 },
      ],
      glance: [
        { label: 'Chamber', value: 'House' },
        { label: 'Website', value: 'judiciary.house.gov', links: [{ label: 'judiciary.house.gov', href: 'https://judiciary.house.gov' }] },
      ],
      subcommittees: [{ key: 'a', href: '/committee/house/hsju01', label: 'Courts' }, { key: 'b', label: 'No link' }],
      subcommitteesNote: 'Current and past.',
      formerNames: [{ name: 'Old name', dates: '1900 to 1950' }, { name: 'Older name', dates: '' }],
      newestNote: 'Newest first.',
      linked: [
        { section: 'Parent committee', items: [{ label: 'Judiciary parent', href: '/committee/house/hsju00' }] },
        { section: 'Meetings and hearings', items: [{ label: 'House published hearings', href: '/browse/hearings?chamber=house' }] },
        { section: 'Prints', items: [{ label: 'House committee prints', href: '/browse/prints?chamber=house' }] },
      ],
      apiPath: 'committee/house/hsju00',
      tab: 'bills',
      tabs: [{ key: 'bills', label: 'Bills', count: 1200 }, { key: 'nominations', label: 'Nominations', count: 2 }],
      ...over,
    },
  });
  const sub = { oldestFirst: false, cfg: { row: () => ({}) }, deps: [], fetchPage: async () => ({ items: [], total: 0 }) };
  const subState = { q: { loading: false }, items: [], details: new Map(), total: 0, pageSize: 50, paged: false };

  test('CommitteeView: the band, count tiles, the lists, subcommittees and former names', async () => {
    const user = userEvent.setup();
    const { push } = useRouter();
    set(committeeHooks.useCommittee, committeeModel());
    set(committeeHooks.committeeSubList, sub);
    set(detailHooks.useSubList, { ...subState, paged: true, total: 120 });
    const { container } = renderWithStore(<CommitteeView chamber="house" code="hsju00" tab="bills" offset={0} />);
    expect(container.firstElementChild).toHaveAttribute('data-band');
    expect(headings()).toEqual(['Judiciary', 'Before the committee', 'At a glance', 'Related', 'Subcommittees', 'Former names']);
    expect(screen.getByText('A former standing committee.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Parent committee: Judiciary parent' })).toHaveAttribute('href', '/committee/house/hsju00');
    expect(screen.queryByRole('link', { name: 'Judiciary parent' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Bills referred' })).toHaveAttribute('href', '/committee/house/hsju00?tab=bills#activity');
    expect(screen.getByText('1,200')).toBeInTheDocument();
    const site = screen.getByRole('link', { name: 'judiciary.house.gov' });
    expect(site).toHaveAttribute('target', '_blank');
    expect(site).toHaveAttribute('href', 'https://judiciary.house.gov');
    expect(screen.getByRole('link', { name: 'House committee prints' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Courts' })).toBeInTheDocument();
    expect(screen.getByText('No link')).toBeInTheDocument();
    expect(screen.getByText('Current and past.')).toBeInTheDocument();
    expect(screen.getByText('1900 to 1950')).toBeInTheDocument();
    expect(screen.getByText('Newest first.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Next|2/ }).some((a) => /tab=bills&offset=50/.test(a.getAttribute('href') || ''))).toBe(true);
    // the arrow keys pick a tab, and the address follows
    act(() => screen.getByRole('tab', { name: /Bills/ }).focus());
    await user.keyboard('{ArrowRight}');
    expect(push).toHaveBeenLastCalledWith('/committee/house/hsju00?tab=nominations', { scroll: false });
    jest.mocked(push).mockClear();
    await user.click(screen.getByRole('tab', { name: /Nominations/ }));
    expect(push).toHaveBeenCalledWith('/committee/house/hsju00?tab=nominations', { scroll: false });
  });

  test('CommitteeView follows the tab in the address, as after Back', () => {
    set(committeeHooks.committeeSubList, sub);
    set(detailHooks.useSubList, subState);
    set(committeeHooks.useCommittee, committeeModel({ tab: 'nominations' }));
    const { rerender } = renderWithStore(<CommitteeView chamber="house" code="hsju00" tab="nominations" offset={0} />);
    expect(screen.getByRole('tab', { name: /Nominations/ })).toHaveAttribute('aria-selected', 'true');
    // nominations come newest first as they are
    expect(screen.queryByText('Newest first.')).toBeNull();
    expect(screen.getByText('Nothing here.')).toBeInTheDocument();
    set(committeeHooks.useCommittee, committeeModel({ tab: 'bills' }));
    rerender(<CommitteeView chamber="house" code="hsju00" tab="bills" offset={0} />);
    expect(screen.getByRole('tab', { name: /Bills/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Newest first.')).toBeInTheDocument();
  });

  test('CommitteeView with a list that failed', () => {
    set(committeeHooks.useCommittee, committeeModel());
    set(committeeHooks.committeeSubList, sub);
    set(detailHooks.useSubList, { ...subState, q: { loading: false, error: new Error('boom') } });
    renderWithStore(<CommitteeView chamber="house" code="hsju00" tab="bills" offset={0} />);
    expect(screen.getByText(/boom/)).toBeInTheDocument();
    expect(screen.queryByText('Nothing here.')).toBeNull();
  });

  test('CommitteeView with no records, subcommittees, former names or parent', () => {
    set(committeeHooks.useCommittee, committeeModel({ sentence: '', parent: null, counts: [], glance: [], subcommittees: [], formerNames: [], linked: [], tab: undefined, tabs: [] }));
    renderWithStore(<CommitteeView chamber="joint" code="jsec00" tab="" offset={0} />);
    expect(headings()).toEqual(['Judiciary']);
    expect(screen.getByText('Nothing published.')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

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

  const meeting = (over = {}) =>
    page({
      bandLabel: 'House hearing',
      heading: 'American Strength',
      sentence: 'December 16 at 10:00 a.m., in the Capitol.',
      linked: [{ section: 'Committees', items: [{ label: 'China Committee', href: '/committee/house/hlzs00' }] }],
      moreLinks: [{ label: 'House committee meetings, 119th Congress', href: '/browse/meetings?congress=119' }],
      witnesses: [{ name: 'Jane Roe', role: 'Expert' }, { name: 'John Doe', role: '' }],
      docs: [{ url: 'https://x.gov/d', label: '', sub: 'a doc' }, { url: 'https://x.gov/e', label: 'Statement', sub: '' }],
      videos: [{ url: 'https://www.youtube.com/x', label: 'YouTube' }],
      ...over,
    });

  test('MeetingView: witnesses, documents, video, then what it relates to', () => {
    set(committeeHooks.useMeeting, { q: ok, m: meeting() });
    const { container } = renderWithStore(<MeetingView congress={119} chamber="house" id="1" />);
    expect(container.firstElementChild).toHaveAttribute('data-band');
    expect(headings()).toEqual(['American Strength', 'Witnesses', 'Documents', 'Video', 'At a glance', 'Related', 'Committees']);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toBeInTheDocument();
    expect(screen.getByText('Jane Roe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Document' })).toHaveAttribute('href', 'https://x.gov/d');
    expect(screen.getByRole('link', { name: 'Statement' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/x');
    expect(screen.getByRole('link', { name: 'House committee meetings, 119th Congress' })).toBeInTheDocument();
  });

  test('MeetingView with no witnesses, documents or video', () => {
    set(committeeHooks.useMeeting, { q: ok, m: meeting({ sentence: '', witnesses: [], docs: [], videos: [] }) });
    renderWithStore(<MeetingView congress={119} chamber="nochamber" id="1" />);
    expect(screen.queryByText('Witnesses')).toBeNull();
    expect(screen.getByText('No documents have been posted for this meeting.')).toBeInTheDocument();
    expect(screen.getByText('No video has been posted for this meeting.')).toBeInTheDocument();
  });

  const hearing = (over = {}) =>
    page({
      bandLabel: 'H. Hrg. 119-1',
      heading: 'Lowering Healthcare Costs',
      linked: [
        { section: 'Committees', items: [{ label: 'Energy', href: '/committee/house/hsif00' }] },
        { section: 'Meeting', items: [{ label: 'Event 9', sub: 'Committee meeting page', href: '/committee-meeting/119/house/9' }] },
      ],
      moreLinks: [{ label: 'More published hearings', href: '/browse/hearings?congress=119' }],
      readLinks: reads,
      witnesses: [{ name: 'Jane Roe', role: 'Expert' }],
      ...over,
    });

  test('HearingView: the transcript, then the witnesses', () => {
    set(committeeHooks.useHearing, { q: ok, m: hearing() });
    renderWithStore(<HearingView congress={119} chamber="house" jacket={63596} />);
    expect(headings()).toEqual(['Lowering Healthcare Costs', 'Read the transcript', 'Witnesses', 'At a glance', 'Related', 'Meeting']);
    expect(screen.getByRole('link', { name: 'Read the text' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Event 9' })).toHaveAttribute('href', '/committee-meeting/119/house/9');
    expect(screen.queryByRole('link', { name: 'Open on congress.gov' })).toBeNull();
  });

  test('HearingView with no text and no witnesses', () => {
    set(committeeHooks.useHearing, { q: ok, m: hearing({ readLinks: [], witnesses: [], sentence: '' }) });
    renderWithStore(<HearingView congress={119} chamber="house" jacket={1} />);
    expect(screen.getByText('No text has been published for this record yet.')).toBeInTheDocument();
    expect(screen.queryByText('Witnesses')).toBeNull();
  });

  test('HearingView: witnesses that failed to load can be asked for again', async () => {
    const retry = jest.fn();
    set(committeeHooks.useHearing, { q: ok, m: hearing({ witnesses: [] }), witnessesFailed: { error: new Error('boom'), retry } });
    renderWithStore(<HearingView congress={119} chamber="house" jacket={1} />);
    expect(screen.getByRole('alert')).toHaveTextContent('boom');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });

  test('a record that failed to load offers it again', async () => {
    const refetch = jest.fn();
    set(committeeHooks.useReport, { q: { error: new Error('boom'), isLoading: false, refetch }, covers: [], text: loadedText, readLinks: [] });
    renderWithStore(<ReportView congress={119} type="hrpt" number={1} />);
    expect(screen.getByRole('alert')).toHaveTextContent('boom');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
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

  const crs = (over = {}) => ({
    band: { number: 'CRS Report R1', status: 'Published June 3' },
    title: 'A report',
    read: [{ label: 'Read the report', url: 'https://x.gov/a' }, { label: 'Open the PDF', url: 'https://x.gov/a.pdf' }],
    glance: [{ label: 'Number', values: [{ text: 'R1' }] }],
    linked: [
      { section: 'Related legislation', items: [{ href: '/bill/119/hr/1', label: 'H.R. 1', sub: 'A bill' }] },
      { section: 'Laws', items: [{ label: 'Public Law 119-1' }] },
      { section: 'Empty group', items: [] },
    ],
    summary: '<p>Sum</p>',
    summaryHtml: true,
    topics: ['Tax'],
    nothing: false,
    apiPath: 'crsreport/R1',
    ...over,
  });
  test('CrsView: read it, the record and the other reports', () => {
    const other = { href: '/crsreport/R2', number: 'R2', title: 'Another', type: 'Report', status: 'Active', date: 'Dec 30' };
    set(recordHooks.useCrsReport, { q: ok, m: crs(), others: [other, { ...other, href: '/crsreport/R3', number: 'R3', status: '', date: '' }], allHref: '/browse/crs' });
    const { unmount } = renderWithStore(<CrsView id="R1" />);
    expect(screen.getByRole('link', { name: 'Read the report' })).toHaveAttribute('href', 'https://x.gov/a');
    expect(screen.getByRole('link', { name: 'Open the PDF' })).toBeInTheDocument();
    expect(screen.getByText('Sum')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 1' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(screen.getByText('Public Law 119-1')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Empty group' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Other reports' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Another' })[0]).toHaveAttribute('href', '/crsreport/R2');
    expect(screen.getByRole('link', { name: 'All CRS reports' })).toHaveAttribute('href', '/browse/crs');
    unmount();
    set(recordHooks.useCrsReport, { q: ok, m: crs({ summaryHtml: false, summary: 'Plain summary' }), others: [], allHref: '/browse/crs' });
    const r2 = renderWithStore(<CrsView id="R1" />);
    expect(screen.getByText('Plain summary')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Other reports' })).toBeNull();
    r2.unmount();
    set(recordHooks.useCrsReport, { q: ok, m: crs({ read: [], summary: null, topics: [], linked: [], nothing: true }), others: [], allHref: '/browse/crs' });
    renderWithStore(<CrsView id="R1" />);
    expect(screen.getByText('No documents have been published for this record yet.')).toBeInTheDocument();
    for (const name of ['Read it', 'Summary', 'Topics']) expect(screen.queryByRole('heading', { name })).toBeNull();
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

  test('BoundRecordView: the band, the parts and the frames', () => {
    const part = (name: string, over = {}) => ({ name, range: '1 to 2', count: '2 pages', href: null, files: [], ...over });
    const m = {
      title: 'Monday, March 17, 1947',
      band: { number: 'Congressional Record, Volume 93', status: '80th Congress, first session' },
      parts: [
        part('Senate'),
        part('Daily Digest', { href: 'https://x.gov/d.pdf', files: [{ label: 'PDF' }] }),
        part('Extensions of Remarks', { href: 'https://x.gov/1.pdf', files: [{ label: 'PDF 1', url: 'https://x.gov/1.pdf' }] }),
      ],
      glance: [{ label: 'Volume', value: '93' }, { label: 'Pages', value: '' }],
      empty: 'None bound.',
      apiPath: 'bound-congressional-record/1947/3/17',
    };
    const nearby = [{ label: 'Tuesday, March 18, 1947', href: '/bound-congressional-record/1947/3/18' }];
    set(recordHooks.useBoundRecord, { q: ok, m, nearby, allHref: '/browse/bound-record' });
    const { unmount } = renderWithStore(<BoundRecordView year={1947} month={3} day={17} />);
    expect(screen.getByRole('heading', { level: 1, name: m.title })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Senate' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Daily Digest' })).toHaveAttribute('href', 'https://x.gov/d.pdf');
    expect(screen.getAllByText('PDF')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: 'PDF' })).toBeNull();
    expect(screen.getByRole('link', { name: 'PDF 1' })).toHaveAttribute('href', 'https://x.gov/1.pdf');
    expect(screen.queryByText('Pages')).toBeNull();
    expect(screen.getByRole('link', { name: nearby[0].label })).toHaveAttribute('href', nearby[0].href);
    expect(screen.getByRole('link', { name: 'All bound volumes' })).toHaveAttribute('href', '/browse/bound-record');
    unmount();
    set(recordHooks.useBoundRecord, { q: ok, m: { ...m, parts: [] }, nearby: [], allHref: '/browse/bound-record' });
    renderWithStore(<BoundRecordView year={1947} month={3} day={17} />);
    expect(screen.getByText('None bound.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All bound volumes' })).toBeInTheDocument();
  });
});
