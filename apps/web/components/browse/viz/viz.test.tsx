import { beforeEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen } from '@congress/test-utils/render';
import * as vizHooks from '@congress/core/browse/viz';
import type { VizProps } from '@congress/core/browse/viz';
import { HouseVotesViz, MeetingsViz, NominationsViz, RecordViz } from './index';
import { DataTableToggle } from '../../charts/core';
import { ChartSection, NeedKey, VizCard } from './shared';
import * as recordExports from './record';

const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('next/navigation');

jest.mock('@congress/core/browse/viz', () => ({
  ...jest.requireActual<object>('@congress/core/browse/viz'),
  meetingLine: jest.fn((m: { title: string }) => ({ when: 'Jan 3', href: '/meeting/1', title: m.title, sub: 'Sub', status: 'Cancelled' })),
  useMeetingsViz: jest.fn(),
  useNominationPipeline: jest.fn(),
  useNominationMargins: jest.fn(),
  useRecordViz: jest.fn(),
  useHouseVotesViz: jest.fn(),
}));
jest.mock('../../charts/viz', () => ({
  PartyMap: ({ points, onSelect }: { points: unknown[]; onSelect: (i: number) => void }) => <button onClick={() => onSelect(0)}>party map {points.length}</button>,
  MarginsChart: ({ votes, onSelect }: { votes: unknown[]; onSelect: (i: number) => void }) => <button onClick={() => onSelect(0)}>margins {votes.length}</button>,
  CalendarHeatmap: ({ onPick }: { onPick: (p: unknown) => void }) => <button onClick={() => onPick({ date: 'd' })}>calendar</button>,
  RecordChart: ({ issues, onSelect }: { issues: unknown[]; onSelect: (i: number) => void }) => <button onClick={() => onSelect(0)}>record chart {issues.length}</button>,
}));
jest.mock('next/navigation', () => {
  const router = { push: jest.fn(), replace: jest.fn() };
  return { router, useRouter: () => router, notFound: () => { throw new Error('NEXT_NOT_FOUND'); } };
});

const set = (fn: unknown, value: unknown) => (fn as jest.Mock).mockReturnValue(value);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- one props object stands in for every chart's own item and detail types
const base: VizProps<any, any> = { congress: 119, sub: '', total: 3, items: [], details: new Map(), showItems: jest.fn(), clearSignal: 0 };
beforeEach(() => {
  router.push.mockReset();
  document.body.innerHTML = '';
});

describe('shared', () => {
  test('VizCard with and without a status or actions; NeedKey', () => {
    const { rerender } = renderWithStore(<VizCard title="T" blurb="B">kid</VizCard>);
    expect(screen.getByText('kid')).toBeInTheDocument();
    rerender(<VizCard title="T" blurb="B" status="3 of 4" actions={<button>Go</button>}>kid</VizCard>);
    expect(screen.getByText('3 of 4')).toBeInTheDocument();
    rerender(<VizCard title="T" blurb="B" actions={<button>Go</button>}>kid</VizCard>);
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
    rerender(<NeedKey />);
    expect(screen.getByText(/needs a congress.gov API key/)).toBeInTheDocument();
  });

  test('ChartSection: heading, note and status; "Hide chart" keeps the heading and note', async () => {
    const user = userEvent.setup();
    renderWithStore(
      <ChartSection title="Pages" blurb="How long." status="Loaded 500 of 2,456" hideable>
        kid
      </ChartSection>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Pages' })).toBeInTheDocument();
    expect(screen.getByText('Loaded 500 of 2,456')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide chart', expanded: true }));
    expect(screen.queryByText('kid')).toBeNull();
    expect(screen.queryByText('Loaded 500 of 2,456')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Pages' })).toBeInTheDocument();
    expect(screen.getByText('How long.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show chart', expanded: false }));
    expect(screen.getByText('kid')).toBeInTheDocument();
  });

  test('ChartSection: without a status or a hide button there is no row', () => {
    renderWithStore(
      <ChartSection title="Pages" blurb="How long.">
        kid
      </ChartSection>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('ChartSection shows the table button, which opens and closes by mouse and keyboard', async () => {
    const user = userEvent.setup();
    const table = () => ({ caption: 'Pages per issue', columns: ['Issue'], rows: [['No. 5']] });
    renderWithStore(
      <ChartSection title="Pages" blurb="How long.">
        <DataTableToggle table={table} />
      </ChartSection>,
    );
    const button = screen.getByRole('button', { name: 'Show data table', expanded: false });
    expect(button.className).not.toContain('sr-only');
    await user.click(button);
    expect(screen.getByRole('table', { name: 'Pages per issue' })).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('record re-exports the page helpers', () => {
    expect(typeof recordExports.pageNum).toBe('function');
    expect(typeof recordExports.recordPages).toBe('function');
  });
});

describe('HouseVotesViz', () => {
  const v = (over = {}) => ({ title: 'Party lines', blurb: 'b', demoKey: false, status: '3 mapped', canMapAll: true, mapping: false, mapLabel: 'Map all', mapAll: jest.fn(), points: [{ href: '/house-vote/119/1/1' }], label: 'lbl', ...over });

  test('draws the map, maps all and opens a vote', async () => {
    const user = userEvent.setup();
    const model = v();
    set(vizHooks.useHouseVotesViz, model);
    renderWithStore(<HouseVotesViz {...base} />);
    await user.click(screen.getByRole('button', { name: 'Map all' }));
    expect(model.mapAll).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'party map 1' }));
    expect(router.push).toHaveBeenCalledWith('/house-vote/119/1/1');
  });

  test('demo key needs a key; nothing to map hides the button', () => {
    set(vizHooks.useHouseVotesViz, v({ demoKey: true, canMapAll: false }));
    renderWithStore(<HouseVotesViz {...base} />);
    expect(screen.getByText(/needs a congress.gov API key/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Map all' })).toBeNull();
  });
});

describe('MeetingsViz', () => {
  const meeting = { href: '/meeting/1', title: 'Hearing' };
  const v = (over = {}) => ({
    title: 'Calendar',
    blurb: 'b',
    demoKey: false,
    count: '5 meetings',
    canFill: true,
    fillHint: 'Fetch details',
    filling: false,
    fillIn: jest.fn(),
    fillError: null,
    fillLabel: 'Fill in',
    upcoming: [meeting],
    strips: [{}],
    start: 0,
    weeks: 4,
    today: 'd',
    setPicked: jest.fn(),
    picked: { date: 'd' },
    pickedTitle: 'Jan 3',
    pickedList: [{ ...meeting, href: '/meeting/2' }],
    ...over,
  });

  test('the meeting count waits for the first meeting, and is left out on the demo key', () => {
    set(vizHooks.useMeetingsViz, v({ strips: [] }));
    const { rerender } = renderWithStore(<MeetingsViz {...base} />);
    expect(screen.queryByText('5 meetings')).toBeNull();
    set(vizHooks.useMeetingsViz, v());
    rerender(<MeetingsViz {...base} />);
    expect(screen.getByText('5 meetings')).toBeInTheDocument();
    set(vizHooks.useMeetingsViz, v({ demoKey: true }));
    rerender(<MeetingsViz {...base} />);
    expect(screen.queryByText('5 meetings')).toBeNull();
  });

  test('a fill that failed says why and offers "Try again"', async () => {
    const user = userEvent.setup();
    const model = v({ fillError: new Error('Upstream is down') });
    set(vizHooks.useMeetingsViz, model);
    renderWithStore(<MeetingsViz {...base} />);
    expect(screen.getByText('Upstream is down')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fill in' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(model.fillIn).toHaveBeenCalled();
  });

  test('upcoming meetings, the calendar, a picked day and filling in', async () => {
    const user = userEvent.setup();
    const model = v();
    set(vizHooks.useMeetingsViz, model);
    renderWithStore(<MeetingsViz {...base} />);
    expect(screen.getByText('Coming up')).toBeInTheDocument();
    expect(screen.getAllByText('Cancelled').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'Jan 3' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'calendar' }));
    expect(model.setPicked).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Fill in' }));
    expect(model.fillIn).toHaveBeenCalled();
  });

  test('waiting for details, nothing upcoming or picked, no fill, no status; demo key', () => {
    const { rerender } = renderWithStore(<MeetingsViz {...base} />);
    set(vizHooks.useMeetingsViz, v({ strips: [], upcoming: [], picked: null, canFill: false }));
    rerender(<MeetingsViz {...base} />);
    expect(screen.getByText('Waiting for meeting details…')).toBeInTheDocument();
    expect(screen.queryByText('Coming up')).toBeNull();
    set(vizHooks.useMeetingsViz, v({ demoKey: true }));
    rerender(<MeetingsViz {...base} />);
    expect(screen.getByText(/needs a congress.gov API key/)).toBeInTheDocument();
  });
});

describe('RecordViz', () => {
  test('a chart that opens an issue, or a loader', async () => {
    const user = userEvent.setup();
    set(vizHooks.useRecordViz, { title: 'Pages', blurb: 'b', list: [{ href: '/record/170/1' }], bars: [{}] });
    const { rerender } = renderWithStore(<RecordViz {...base} />);
    await user.click(screen.getByRole('button', { name: 'record chart 1' }));
    expect(router.push).toHaveBeenCalledWith('/record/170/1');
    set(vizHooks.useRecordViz, { title: 'Pages', blurb: 'b', list: [], bars: [] });
    rerender(<RecordViz {...base} />);
    expect(screen.getByText('Loading issues…')).toBeInTheDocument();
  });
});

describe('NominationsViz', () => {
  const bars = [
    { id: 'a', label: 'In committee', value: 5, note: 'a note', disabled: false },
    { id: 'b', label: 'Confirmed', value: 5, disabled: false },
    { id: 'c', label: 'Withdrawn', value: 0, disabled: true },
  ];
  const table = () => ({ caption: 'Nominations by where they stand', columns: ['Stage'], rows: [['In committee']] });
  const pipeline = (over = {}) => ({ q: { loading: false }, bars, table, picked: null, empty: '', retry: jest.fn(), title: 'Pipeline', blurb: 'b', legend: '10 nominations', loadingMsg: 'Loading nominations…', splits: [['stage', 'Stage'], ['kind', 'Kind']], split: 'stage', setSplit: jest.fn(), pick: jest.fn<(k: string) => boolean>(() => true), ...over });
  const margins = (over = {}) => ({ loading: false, error: undefined, votes: [{ href: '/vote/senate/119/1/5' }], count: '1 vote', summary: 'The summary.', missing: '', retrying: false, start: 0, end: 1, title: 'Margins', blurb: 'b', empty: 'No votes.', retry: jest.fn(), ...over });

  test('the pipeline picks a stage and the margins chart opens a vote', async () => {
    const user = userEvent.setup();
    const p = pipeline();
    set(vizHooks.useNominationPipeline, p);
    set(vizHooks.useNominationMargins, margins());
    const items = document.createElement('div');
    items.id = 'items';
    items.scrollIntoView = jest.fn();
    document.body.appendChild(items);
    renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    await user.click(screen.getByRole('button', { name: /^In committee ?, 5/ }));
    expect(p.pick).toHaveBeenCalledWith('a');
    expect(items.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(screen.queryByRole('button', { name: /Withdrawn/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show data table' }));
    expect(screen.getByRole('table', { name: 'Nominations by where they stand' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Kind' }));
    expect(p.setSplit).toHaveBeenCalledWith('kind');
    expect(screen.getByText('The summary.')).toBeInTheDocument();
    expect(screen.getByText('1 vote')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'margins 1' }));
    expect(router.push).toHaveBeenCalledWith('/vote/senate/119/1/5');
  });

  test('choosing the chosen stage again unpicks it, and nothing scrolls', async () => {
    const user = userEvent.setup();
    const p = pipeline({ picked: 'a', pick: jest.fn<(k: string) => boolean>(() => false) });
    set(vizHooks.useNominationPipeline, p);
    set(vizHooks.useNominationMargins, margins({ summary: '' }));
    renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    await user.click(screen.getByRole('button', { name: /^In committee ?, 5/, pressed: true }));
    expect(p.pick).toHaveBeenCalledWith('a');
    expect(screen.queryByText('The summary.')).toBeNull();
  });

  test('a picked stage with no #items element', async () => {
    const user = userEvent.setup();
    set(vizHooks.useNominationPipeline, pipeline());
    set(vizHooks.useNominationMargins, margins());
    renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    await user.click(screen.getByRole('button', { name: /^Confirmed ?, 5/ }));
    expect(screen.getByText('margins 1')).toBeInTheDocument();
  });

  test('one session missing: the line and "Try again" over the chart, or alone with no votes', async () => {
    const user = userEvent.setup();
    const missing = 'Votes from the first session didn’t load.';
    const m = margins({ missing });
    set(vizHooks.useNominationPipeline, pipeline());
    set(vizHooks.useNominationMargins, m);
    const { rerender } = renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    expect(screen.getByText(missing)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'margins 1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(m.retry).toHaveBeenCalled();
    set(vizHooks.useNominationMargins, margins({ missing, votes: [] }));
    rerender(<NominationsViz {...base} />);
    expect(screen.getByText(missing)).toBeInTheDocument();
    expect(screen.queryByText('No votes.')).toBeNull();
  });

  test('a failed load offers "Try again"; an empty Congress says so, with no chart or count', async () => {
    const user = userEvent.setup();
    const p = pipeline({ q: { loading: false, error: 'pipeline broke' } });
    set(vizHooks.useNominationPipeline, p);
    set(vizHooks.useNominationMargins, margins({ votes: [], error: undefined }));
    const { rerender } = renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(p.retry).toHaveBeenCalled();
    const m = margins({ votes: [], error: 'margins broke' });
    set(vizHooks.useNominationPipeline, pipeline());
    set(vizHooks.useNominationMargins, m);
    rerender(<NominationsViz {...base} />);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(m.retry).toHaveBeenCalled();
    set(vizHooks.useNominationMargins, margins({ votes: [], error: undefined }));
    set(vizHooks.useNominationPipeline, pipeline({ empty: 'No nominations in this Congress yet.', legend: '0 nominations' }));
    rerender(<NominationsViz {...base} />);
    expect(screen.getByText('No nominations in this Congress yet.')).toBeInTheDocument();
    expect(screen.queryByText('0 nominations')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hide chart' })).toBeNull();
  });

  test('loading, error and empty states', () => {
    set(vizHooks.useNominationPipeline, pipeline({ q: { loading: true } }));
    set(vizHooks.useNominationMargins, margins({ loading: true }));
    const { rerender } = renderWithStore(<NominationsViz {...base} />, { config: { demoKey: false } });
    expect(screen.getByText('Loading nominations…')).toBeInTheDocument();
    expect(screen.getByText('Loading Senate votes…')).toBeInTheDocument();
    set(vizHooks.useNominationPipeline, pipeline({ q: { loading: false, error: 'pipeline broke' } }));
    set(vizHooks.useNominationMargins, margins({ votes: [], error: 'margins broke' }));
    rerender(<NominationsViz {...base} />);
    expect(screen.getByText(/pipeline broke/)).toBeInTheDocument();
    expect(screen.queryByText('10 nominations')).toBeNull();
    expect(screen.getByText(/margins broke/)).toBeInTheDocument();
    set(vizHooks.useNominationMargins, margins({ votes: [], error: undefined }));
    rerender(<NominationsViz {...base} />);
    expect(screen.getByText('No votes.')).toBeInTheDocument();
  });

  test('the pipeline needs a key on the demo key: its heading shows and nothing loads', () => {
    (vizHooks.useNominationPipeline as jest.Mock).mockClear();
    set(vizHooks.useNominationMargins, margins());
    renderWithStore(<NominationsViz {...base} />, { config: { demoKey: true } });
    expect(screen.getByRole('heading', { name: vizHooks.NOMINATION_PIPELINE.title })).toBeInTheDocument();
    expect(screen.getByText(vizHooks.NOMINATION_PIPELINE.blurb)).toBeInTheDocument();
    expect(screen.getByText(/needs a congress.gov API key/)).toBeInTheDocument();
    expect(vizHooks.useNominationPipeline).not.toHaveBeenCalled();
  });
});
