import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { billAction, billDetail } from '@congress/test-utils/fixtures/bills';
import { progressFromActions, stagesFor } from '@congress/core/status';
import { CosponsorSupport, ProgressCard } from './charts';
import { AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './tabs';

let stub: FetchStub;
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

describe('CosponsorSupport', () => {
  const cos = (over = {}) => ({ bioguideId: 'C1', fullName: 'Rep. Co [D-OR]', party: 'D', state: 'OR', sponsorshipDate: '2025-02-01', ...over });
  const bill = billDetail();

  test('nothing without sponsor or cosponsors', () => {
    const { container } = renderWithStore(<CosponsorSupport bill={billDetail({ sponsors: undefined })} cosponsorCount={0} state={state()} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('nothing while loading or failed (the list says so), then the party bars and a chart', () => {
    const { container, rerender } = renderWithStore(<CosponsorSupport bill={bill} cosponsorCount={2} state={state({ loading: true })} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CosponsorSupport bill={bill} cosponsorCount={2} state={state({ error: new Error('cos boom') })} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CosponsorSupport bill={bill} cosponsorCount={2} state={state({ data: [cos(), cos({ bioguideId: 'C2', party: 'R' })] as never })} />);
    expect(screen.getByText(/Bipartisan/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Support over time' })).toBeInTheDocument();
  });

  test('the demo key says why there is no chart', () => {
    renderWithStore(<CosponsorSupport bill={bill} cosponsorCount={2} state={state({ loading: true })} />, { config: { demoKey: true } });
    expect(screen.getByRole('heading', { name: 'Cosponsor support' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Support by party' })).toBeNull();
    expect(screen.getByText(/API key/)).toBeInTheDocument();
  });

  test('single party, a lone sponsor and no cosponsors', () => {
    const { rerender } = renderWithStore(<CosponsorSupport bill={bill} cosponsorCount={1} state={state({ data: [cos({ party: 'R' })] as never })} />);
    expect(screen.getByText(/Single-party|Bipartisan/)).toBeInTheDocument();
    rerender(<CosponsorSupport bill={bill} cosponsorCount={0} state={state({ data: [] })} />);
    expect(screen.getByRole('heading', { name: 'Support by party' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Support over time' })).toBeNull();
    expect(screen.queryByText(/Bipartisan|Single-party/)).toBeNull();
    rerender(<CosponsorSupport bill={bill} cosponsorCount={0} state={state()} />);
    expect(screen.getByRole('heading', { name: 'Support by party' })).toBeInTheDocument();
  });

  test('the progress chart can be hidden and shown', async () => {
    renderWithStore(<ProgressCard bill={bill} actions={[billAction()]} stages={stagesFor('HR', 'House')} progress={progressFromActions([billAction()], 'hr')} amendments={state({ data: [] }) as never} />);
    await userEvent.click(screen.getByRole('button', { name: 'Hide chart' }));
    expect(screen.queryByRole('img', { name: /Timeline/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Show chart' }));
    expect(screen.getByRole('button', { name: 'Hide chart' })).toBeInTheDocument();
  });
});

describe('CosponsorsTab', () => {
  const cos = (over = {}) => ({ bioguideId: 'C1', firstName: 'Cy', lastName: 'Co', fullName: 'Rep. Co, Cy [D-OR-3]', party: 'D', state: 'OR', district: 3, sponsorshipDate: '2025-02-01', ...over });
  test('count zero, loading and error', () => {
    const { rerender } = renderWithStore(<CosponsorsTab count={0} state={state()} />);
    expect(screen.getByText('No cosponsors.')).toBeInTheDocument();
    rerender(<CosponsorsTab count={2} state={state({ loading: true })} />);
    expect(screen.getByText('Loading cosponsors…')).toBeInTheDocument();
    rerender(<CosponsorsTab count={2} state={state({ error: new Error('cs fail') })} />);
    expect(screen.getByText(/cs fail/)).toBeInTheDocument();
  });

  test('filters by party, independents and withdrawn; an empty group says so', async () => {
    const user = userEvent.setup();
    const data = [cos(), cos({ bioguideId: 'C2', party: 'I', fullName: 'Rep. In, Al [I-VT]', isOriginalCosponsor: true, sponsorshipDate: '2025-03-01', state: 'VT', district: undefined }), cos({ bioguideId: 'C3', sponsorshipWithdrawnDate: '2025-04-01' })] as never;
    renderWithStore(<CosponsorsTab count={3} state={state({ data })} />);
    expect(screen.getByRole('radiogroup', { name: 'Show cosponsors' })).toBeInTheDocument();
    expect(screen.getByText('2 active cosponsors')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Rep. Co, Cy' })).toHaveAttribute('href', '/member/C1');
    expect(screen.getByText('Democrat, Oregon, district 3')).toBeInTheDocument();
    expect(screen.getByText('original cosponsor, joined Mar 1, 2025')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Republicans' }));
    expect(screen.getByText('No cosponsors in this group.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Independents' }));
    expect(screen.getByText('Independent, Vermont')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Withdrawn 1' }));
    expect(screen.getByText('withdrew Apr 1, 2025')).toBeInTheDocument();
  });

  test('one cosponsor is singular; no data yet is empty', () => {
    const { rerender } = renderWithStore(<CosponsorsTab count={1} state={state({ data: [cos()] as never })} />);
    expect(screen.getByText('1 active cosponsor')).toBeInTheDocument();
    rerender(<CosponsorsTab count={1} state={state()} />);
    expect(screen.getByText('No active cosponsors.')).toBeInTheDocument();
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
    expect(await screen.findByText('New, Feb 1, 2025. From the Congressional Research Service.')).toBeInTheDocument();
    expect(screen.getAllByText(/^Summary/).length).toBeGreaterThan(0);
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
    expect(await screen.findByText(/Only, /)).toBeInTheDocument();
  });

  test('text versions: loading, links with safe urls only, no type or date, none, error', async () => {
    stub = stubFetch({ [`${B}/text`]: { body: { textVersions: [{ type: 'Enrolled', date: '2025-07-04', formats: [{ type: 'PDF', url: 'https://x.gov/a.pdf' }, { url: 'https://x.gov/b' }, { type: 'Bad', url: 'javascript:x' }] }, { formats: undefined }] } } });
    const release = stub.hold();
    const { unmount } = renderWithStore(<TextTab arg={arg} />);
    expect(screen.getByText('Loading text versions…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('link', { name: 'PDF' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'Link' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Bad' })).toBeNull();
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
  const q = (over = {}) => ({ data: undefined, isLoading: false, isFetching: false, error: undefined, refetch: () => {}, ...over });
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
    expect(screen.getByText('Identical bill, Related')).toBeInTheDocument();
    expect(screen.getByText('Companion')).toBeInTheDocument();
  });
});

