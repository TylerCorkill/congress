import { afterEach, beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { billAction, billActionFull, billDetail } from '@congress/test-utils/fixtures/bills';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { progressFromActions, stagesFor } from '@congress/core/status';
import * as rollCallHooks from '@congress/core/views/rollCall';
import type { VoteRef } from '@congress/core/votes';
import { ProgressCard, SupportCard } from './charts';
import { ActionsTab, AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './tabs';
import { VotesTab } from './votes';

jest.mock('@congress/core/views/rollCall', () => ({ ...jest.requireActual<object>('@congress/core/views/rollCall'), useRollCall: jest.fn() }));
const useRollCall = jest.mocked(rollCallHooks.useRollCall);
const answer = (a: object) => useRollCall.mockReturnValue({ data: undefined, error: undefined, isLoading: false, ...a } as ReturnType<typeof rollCallHooks.useRollCall>);

let stub: FetchStub;
beforeEach(() => {
  useRollCall.mockReset();
});
afterEach(() => stub?.restore());

const state = <T,>(over: Partial<{ data: T; error: Error; loading: boolean }> = {}) => ({ data: undefined, error: undefined, loading: false, ...over }) as { data: T | undefined; error: Error | undefined; loading: boolean };

describe('ProgressCard', () => {
  const bill = billDetail({ amendments: { count: 3 } });
  const actions = [billAction(), billAction({ actionDate: '2025-01-04', text: 'Referred to committee' })];
  const stages = stagesFor('HR', 'House');
  const progress = progressFromActions(actions, 'hr');
  const amdt = (over = {}) => ({ congress: 119, type: 'SAMDT', number: '1', latestAction: { actionDate: '2025-01-04', text: 'agreed to' }, ...over });
  const card = (q: ReturnType<typeof state>, b = bill, a = actions) => <ProgressCard bill={b} actions={a} stages={stages} progress={progress} amendments={q as never} />;

  test('nothing without actions', () => {
    const { container } = renderWithStore(card(state(), bill, []));
    expect(container).toBeEmptyDOMElement();
  });

  test('loading, error, and the demo-key note', () => {
    const { rerender } = renderWithStore(card(state({ loading: true })));
    expect(screen.getByText('Loading amendments…')).toBeInTheDocument();
    rerender(card(state({ error: new Error('amdt boom') })));
    expect(screen.getByText(/amdt boom/)).toBeInTheDocument();
    rerender(card(state({ data: [] })));
    expect(screen.queryByText(/need an API key/)).toBeNull();
  });

  test('demo key notes missing amendment marks', () => {
    renderWithStore(card(state({ data: [] })), { config: { demoKey: true } });
    expect(screen.getByText(/Amendment marks need an API key/)).toBeInTheDocument();
  });

  test('amendments: placed, undated and truncated notes', () => {
    const { rerender } = renderWithStore(card(state({ data: [amdt(), amdt({ number: '2', latestAction: undefined })] })));
    expect(screen.getByText(/1 with no recorded action is not shown/)).toBeInTheDocument();
    expect(screen.getByText(/Showing the first 2 of 3/)).toBeInTheDocument();
    rerender(card(state({ data: [amdt(), amdt({ number: '2', latestAction: undefined }), amdt({ number: '3', latestAction: undefined })] })));
    expect(screen.getByText(/2 with no recorded action are not shown/)).toBeInTheDocument();
    rerender(card(state({ data: [amdt()] }), billDetail({ amendments: { count: 1 } })));
    expect(screen.queryByText(/Showing the first/)).toBeNull();
  });

  test('a bill without an amendments count', () => {
    renderWithStore(card(state({ data: [] }), billDetail({ amendments: undefined })), { config: { demoKey: true } });
    expect(screen.queryByText(/Amendment marks need/)).toBeNull();
  });

  test('a one-day span is singular', () => {
    renderWithStore(card(state({ data: [] }), bill, [billAction({ actionDate: '2025-01-03' }), billAction({ actionDate: '2025-01-04' })]));
    expect(screen.getByText(/· 1 day\./)).toBeInTheDocument();
  });
});

describe('SupportCard', () => {
  const cos = (over = {}) => ({ bioguideId: 'C1', fullName: 'Rep. Co [D-OR]', party: 'D', state: 'OR', sponsorshipDate: '2025-02-01', ...over });
  const bill = billDetail();

  test('nothing without sponsor or cosponsors', () => {
    const { container } = renderWithStore(<SupportCard bill={billDetail({ sponsors: undefined })} cosponsorCount={0} state={state()} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('loading, error and the party bars with a chart', () => {
    const { rerender } = renderWithStore(<SupportCard bill={bill} cosponsorCount={2} state={state({ loading: true })} />);
    expect(screen.getByText('Loading cosponsors…')).toBeInTheDocument();
    rerender(<SupportCard bill={bill} cosponsorCount={2} state={state({ error: new Error('cos boom') })} />);
    expect(screen.getByText(/cos boom/)).toBeInTheDocument();
    rerender(<SupportCard bill={bill} cosponsorCount={2} state={state({ data: [cos(), cos({ bioguideId: 'C2', party: 'R' })] as never })} />);
    expect(screen.getByText('Bipartisan')).toBeInTheDocument();
    expect(screen.getByText('Support over time')).toBeInTheDocument();
  });

  test('single party, a lone sponsor and no cosponsors', () => {
    const { rerender } = renderWithStore(<SupportCard bill={bill} cosponsorCount={1} state={state({ data: [cos({ party: 'R' })] as never })} />);
    expect(screen.getByText('Single-party')).toBeInTheDocument();
    rerender(<SupportCard bill={bill} cosponsorCount={0} state={state({ data: [] })} />);
    expect(screen.getByText('No cosponsors yet.')).toBeInTheDocument();
    expect(screen.queryByText('Bipartisan')).toBeNull();
    rerender(<SupportCard bill={bill} cosponsorCount={0} state={state()} />);
    expect(screen.getByText('No cosponsors yet.')).toBeInTheDocument();
  });
});

describe('ActionsTab', () => {
  test('empty, then newest first with committees and a show-all toggle', async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithStore(<ActionsTab actions={[]} congress={119} />);
    expect(screen.getByText('No actions recorded yet.')).toBeInTheDocument();
    const many = Array.from({ length: 30 }, (_, i) => billAction({ actionDate: `2025-01-${String(i + 1).padStart(2, '0')}`, text: `Action ${i}` }));
    rerender(<ActionsTab actions={[billActionFull({ committees: [{ name: 'Linked', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json' }, { name: 'Plain' }] }), ...many]} congress={119} />);
    expect(screen.getByRole('link', { name: 'Linked' })).toBeInTheDocument();
    expect(screen.getByText(/Plain/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /All actions \(31\)/ }));
    expect(screen.getByRole('button', { name: 'Fewer actions' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fewer actions' }));
  });
});

describe('CosponsorsTab', () => {
  const cos = (over = {}) => ({ bioguideId: 'C1', firstName: 'Cy', lastName: 'Co', fullName: 'Rep. Co, Cy [D-OR-3]', party: 'D', state: 'OR', district: 3, sponsorshipDate: '2025-02-01', ...over });
  const sponsor = billDetail().sponsors![0];

  test('count zero, loading and error', () => {
    const { rerender } = renderWithStore(<CosponsorsTab sponsor={sponsor} count={0} state={state()} />);
    expect(screen.getByText('No cosponsors.')).toBeInTheDocument();
    rerender(<CosponsorsTab count={2} state={state({ loading: true })} />);
    expect(screen.getByText('Loading cosponsors…')).toBeInTheDocument();
    rerender(<CosponsorsTab count={2} state={state({ error: new Error('cs fail') })} />);
    expect(screen.getByText(/cs fail/)).toBeInTheDocument();
  });

  test('filters by party, independents and withdrawn; an empty group says so', async () => {
    const user = userEvent.setup();
    const data = [cos(), cos({ bioguideId: 'C2', party: 'I', fullName: 'Rep. In, Al [I-VT]', isOriginalCosponsor: true, sponsorshipDate: '2025-03-01', state: 'VT', district: undefined }), cos({ bioguideId: 'C3', sponsorshipWithdrawnDate: '2025-04-01' })] as never;
    renderWithStore(<CosponsorsTab sponsor={sponsor} count={3} state={state({ data })} />);
    expect(screen.getByText('2 active cosponsors')).toBeInTheDocument();
    expect(screen.getByText(/original cosponsor/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Rep' }));
    expect(screen.getByText('No cosponsors in this group.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Ind' }));
    expect(screen.getByText(/In, Al/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Withdrawn/ }));
    expect(screen.getByText(/withdrew/)).toBeInTheDocument();
  });

  test('one cosponsor is singular; no data yet is empty', () => {
    const { rerender } = renderWithStore(<CosponsorsTab count={1} state={state({ data: [cos()] as never })} />);
    expect(screen.getByText('1 active cosponsor')).toBeInTheDocument();
    rerender(<CosponsorsTab count={1} state={state()} />);
    expect(screen.getByText('No cosponsors.')).toBeInTheDocument();
  });
});

describe('AmendmentsTab', () => {
  const am = (over = {}) => ({ congress: 119, type: 'SAMDT', number: '1', purpose: 'Purpose text', latestAction: { actionDate: '2025-01-05', text: 'Amendment agreed to.' }, ...over });

  test('count zero, loading, error', () => {
    const { rerender } = renderWithStore(<AmendmentsTab count={0} state={state()} congress={119} />);
    expect(screen.getByText('No amendments.')).toBeInTheDocument();
    rerender(<AmendmentsTab count={1} state={state({ loading: true })} congress={119} />);
    expect(screen.getByText('Loading amendments…')).toBeInTheDocument();
    rerender(<AmendmentsTab count={1} state={state({ error: new Error('am fail') })} congress={119} />);
    expect(screen.getByText(/am fail/)).toBeInTheDocument();
  });

  test('rows with outcome, dates, descriptions and a truncation note', () => {
    const data = [am(), am({ number: '2', type: 'HAMDT', congress: undefined, purpose: undefined, description: 'A description', latestAction: { actionDate: '2025-01-04', text: 'Rejected.' } }), am({ number: '3', purpose: undefined, latestAction: undefined }), am({ number: '4', latestAction: { actionDate: '2025-01-01', text: 'Referred.' } })] as never;
    renderWithStore(<AmendmentsTab count={6} state={state({ data })} congress={119} />);
    expect(screen.getByText('Adopted')).toBeInTheDocument();
    expect(screen.getByText('Rejected')).toBeInTheDocument();
    expect(screen.getByText('A description')).toBeInTheDocument();
    expect(screen.getByText(/Showing the first 4 of 6/)).toBeInTheDocument();
  });

  test('no data yet lists nothing', () => {
    renderWithStore(<AmendmentsTab count={1} state={state()} congress={119} />);
    expect(screen.queryByRole('listitem')).toBeNull();
  });
});

describe('SummariesTab and TextTab', () => {
  const arg = { congress: 119, billType: 'hr' as const, billNumber: 1 };
  const B = '/api/cg/bill/119/hr/1';

  test('summaries: loading, a latest with older folded, none, and error', async () => {
    stub = stubFetch({ [`${B}/summaries`]: { body: { summaries: [{ actionDesc: 'New', actionDate: '2025-02-01', updateDate: '2025-02-02', text: '<p>new</p>' }, { actionDate: '2025-01-01', updateDate: '2025-01-02' }, { actionDesc: '', updateDate: '2024-01-01' }] } } });
    const release = stub.hold();
    const { unmount } = renderWithStore(<SummariesTab arg={arg} />);
    expect(screen.getByText('Loading summaries…')).toBeInTheDocument();
    release();
    expect(await screen.findByText(/New · Feb 1, 2025/)).toBeInTheDocument();
    expect(screen.getAllByText(/Summary ·/).length).toBeGreaterThan(0);
    unmount();
    stub.restore();
    stub = stubFetch({ [`${B}/summaries`]: { body: { summaries: [] } } });
    const none = renderWithStore(<SummariesTab arg={arg} />);
    expect(await screen.findByText(/No CRS summary yet/)).toBeInTheDocument();
    none.unmount();
    stub.restore();
    stub = stubFetch({ [`${B}/summaries`]: { status: 500, body: { error: 'sum fail' } } });
    renderWithStore(<SummariesTab arg={arg} />);
    expect(await screen.findByText(/sum fail|500/)).toBeInTheDocument();
  });

  test('summaries: a latest with no text', async () => {
    stub = stubFetch({ [`${B}/summaries`]: { body: { summaries: [{ actionDesc: 'Only', actionDate: '2025-02-01', updateDate: '2025-02-02' }] } } });
    renderWithStore(<SummariesTab arg={arg} />);
    expect(await screen.findByText(/Only · /)).toBeInTheDocument();
  });

  test('text versions: loading, links with safe urls only, no type or date, none, error', async () => {
    stub = stubFetch({ [`${B}/text`]: { body: { textVersions: [{ type: 'Enrolled', date: '2025-07-04', formats: [{ type: 'PDF', url: 'https://x.gov/a.pdf' }, { url: 'https://x.gov/b' }, { type: 'Bad', url: 'javascript:x' }] }, { formats: undefined }] } } });
    const release = stub.hold();
    const { unmount } = renderWithStore(<TextTab arg={arg} />);
    expect(screen.getByText('Loading text versions…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('link', { name: 'PDF ↗' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Link ↗' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Bad ↗' })).toBeNull();
    expect(screen.getByText('Text')).toBeInTheDocument();
    unmount();
    stub.restore();
    stub = stubFetch({ [`${B}/text`]: { body: { textVersions: [] } } });
    const none = renderWithStore(<TextTab arg={arg} />);
    expect(await screen.findByText('No text published yet.')).toBeInTheDocument();
    none.unmount();
    stub.restore();
    stub = stubFetch({ [`${B}/text`]: { status: 500, body: { error: 'txt fail' } } });
    renderWithStore(<TextTab arg={arg} />);
    expect(await screen.findByText(/txt fail|500/)).toBeInTheDocument();
  });
});

describe('RelatedTab', () => {
  const q = (over = {}) => ({ data: undefined, isLoading: false, isFetching: false, error: undefined, ...over });
  test('count zero, loading, fetching without data, error', () => {
    const { rerender } = renderWithStore(<RelatedTab count={0} query={q()} congress={119} />);
    expect(screen.getByText('No related bills.')).toBeInTheDocument();
    rerender(<RelatedTab count={1} query={q({ isLoading: true })} congress={119} />);
    expect(screen.getByText('Loading related bills…')).toBeInTheDocument();
    rerender(<RelatedTab count={1} query={q({ isFetching: true })} congress={119} />);
    expect(screen.getByText('Loading related bills…')).toBeInTheDocument();
    rerender(<RelatedTab count={1} query={q({ error: 'rel fail' })} congress={119} />);
    expect(screen.getByText(/rel fail/)).toBeInTheDocument();
    rerender(<RelatedTab count={1} query={q({ data: {} })} congress={119} />);
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  test('rows with relationships, the misspelled latest-action key, other Congresses and none', () => {
    const data = {
      relatedBills: [
        { congress: 119, type: 'S', number: 5, title: 'Companion', latestAction: { actionDate: '2025-02-02', text: 'Referred.' }, relationshipDetails: [{ type: 'Identical bill', identifiedBy: 'CRS' }, { type: 'Related', identifiedBy: 'CRS' }] },
        { congress: 118, type: 'HR', number: 77, lastestAction: { actionDate: '2024-02-02', text: 'Old.' } },
        { congress: 119, type: 'HR', number: 9 },
      ],
    };
    renderWithStore(<RelatedTab count={3} query={q({ data: data as never })} congress={119} />);
    expect(screen.getByText('Identified by CRS')).toBeInTheDocument();
    expect(screen.getByText('118th Congress')).toBeInTheDocument();
    expect(screen.getByText('Old.', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Companion')).toBeInTheDocument();
  });
});

describe('VotesTab', () => {
  const ref = (over: Partial<VoteRef> = {}): VoteRef => ({ chamber: 'Senate', congress: 119, session: 1, roll: 372, date: '2025-07-15', label: 'On the nomination', url: 'https://www.senate.gov/x', ...over });

  test('no votes', () => {
    renderWithStore(<VotesTab votes={[]} />);
    expect(screen.getByText(/No recorded roll-call votes/)).toBeInTheDocument();
  });

  test('demo key lists links, with the chart notice only for several', () => {
    const { rerender } = renderWithStore(<VotesTab votes={[ref(), ref({ chamber: 'House', roll: 190, label: undefined })]} />, { config: { demoKey: true } });
    expect(screen.getByRole('link', { name: 'Senate · Record vote 372' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'House · Roll no. 190' })).toBeInTheDocument();
    expect(screen.getByText(/needs a congress.gov API key/)).toBeInTheDocument();
    rerender(<VotesTab votes={[ref()]} />);
    expect(screen.queryByText(/needs a congress.gov API key/)).toBeNull();
  });

  test('a loaded vote shows result, tally and party split', () => {
    answer({ data: rollCall() });
    renderWithStore(<VotesTab votes={[ref()]} />);
    expect(screen.getByText('Nomination Confirmed')).toBeInTheDocument();
    expect(screen.getByText('2 Yes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How each member voted' })).toBeInTheDocument();
  });

  test('result tones and a vote with no question fall back to the label', () => {
    answer({ data: rollCall({ result: 'Failed', question: '' }) });
    const { rerender } = renderWithStore(<VotesTab votes={[ref()]} />);
    expect(screen.getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('On the nomination')).toBeInTheDocument();
    answer({ data: rollCall({ result: 'Pending' }) });
    rerender(<VotesTab votes={[ref({ roll: 373 })]} />);
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  test('loading, errors (modern, pre-115 House, no link) and a vote with no one voting yes or no', () => {
    answer({ isLoading: true });
    const { rerender } = renderWithStore(<VotesTab votes={[ref()]} />);
    expect(screen.getByText('Loading how members voted…')).toBeInTheDocument();
    answer({ error: 'row fail' });
    rerender(<VotesTab votes={[ref({ roll: 1 })]} />);
    expect(screen.getByText(/row fail/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the official roll call ↗' })).toBeInTheDocument();
    answer({});
    rerender(<VotesTab votes={[ref({ roll: 2, url: undefined, label: undefined })]} />);
    expect(screen.getByText(/Roll call not available/)).toBeInTheDocument();
    rerender(<VotesTab votes={[ref({ chamber: 'House', congress: 110, roll: 3 })]} />);
    expect(screen.getByText(/from the 115th Congress/)).toBeInTheDocument();
    answer({ data: rollCall({ members: [] }) });
    rerender(<VotesTab votes={[ref({ roll: 4 })]} />);
    expect(screen.getByText(/0 Yes/)).toBeInTheDocument();
  });

  test('re-delivering the same roll call keeps the loaded map, and same-day votes sort by roll', () => {
    answer({ data: rollCall() });
    const a = ref({ roll: 5, date: '2025-07-15' });
    const b = ref({ roll: 4, date: '2025-07-15' });
    const { rerender } = renderWithStore(<VotesTab votes={[a, b]} />);
    rerender(<VotesTab votes={[{ ...a }, { ...b }]} />);
    expect(screen.getByText('Yes share by party')).toBeInTheDocument();
  });

  test('two loaded votes draw the chart, and a mark scrolls to its row', () => {
    answer({ data: rollCall() });
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    renderWithStore(<VotesTab votes={[ref(), ref({ roll: 373, date: '2025-07-16' })]} />);
    expect(screen.getByText('Yes share by party')).toBeInTheDocument();
    const marks = screen.getAllByRole('img').flatMap((e) => [...e.querySelectorAll('[style*="cursor"]')]);
    fireEvent.click(marks[0]);
    expect(scroll).toHaveBeenCalled();
  });

  test('two votes still loading show a loader in place of the chart', () => {
    answer({ isLoading: true });
    renderWithStore(<VotesTab votes={[ref(), ref({ roll: 373 })]} />);
    expect(screen.getByText('Loading roll calls…')).toBeInTheDocument();
  });
});
