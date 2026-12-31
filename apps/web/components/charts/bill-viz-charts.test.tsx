// The bill and Browse charts with small data sets: each draws its SVG at the measured width,
// forwards a picked mark to its callback and offers the data table.
import { describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { fireEvent, render, renderWithStore, screen } from '@congress/test-utils/render';
import type { ChartName } from '@congress/core/analytics';
import type { Tip } from '@congress/core/charts/scene';
import { AmendmentLegend, ProgressChart, SupportChart, VoteChart } from './billCharts';
import { BarRows, CalendarHeatmap, CongressBars, MarginBars, MarginsChart, MonthBars, PartyMap, RecordChart, ShareBar, Treemap } from './viz';

const DAY = 86_400_000;
const T0 = Date.UTC(2024, 0, 1);
const tip: Tip = [{ head: [{ b: 'Mark' }] }, { hint: 'Click to open' }];

type Track = ReturnType<typeof renderWithStore>['track'];

// Opening the table sends one event, closing it none, and opening it again another.
async function table(user: ReturnType<typeof userEvent.setup>, track: Track, chart: ChartName) {
  track.mockClear();
  await user.click(screen.getByRole('button', { name: 'Show data table' }));
  expect(track).toHaveBeenCalledWith('chart', { chart, action: 'table' });
  expect(track).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: 'Hide data table' }));
  expect(track).toHaveBeenCalledTimes(1);
  screen.getByRole('button', { name: 'Show data table' }).focus();
  await user.keyboard('{Enter}');
  expect(track).toHaveBeenCalledTimes(2);
  expect(track).toHaveBeenLastCalledWith('chart', { chart, action: 'table' });
  return screen.getByRole('region');
}

// A click on a mark sends one event, before the chart's own action.
function open(mark: Element, track: Track, chart: ChartName, action: jest.Mock) {
  track.mockClear();
  fireEvent.click(mark);
  expect(track).toHaveBeenCalledWith('chart', { chart, action: 'open' });
  expect(track).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledTimes(1);
  expect(track.mock.invocationCallOrder[0]).toBeLessThan(action.mock.invocationCallOrder[0]);
}

const clickable = () => screen.getByRole('img').querySelector('[style*="cursor"]')!;

describe('bill charts', () => {
  test('AmendmentLegend names the outcomes', () => {
    render(<AmendmentLegend />);
    expect(screen.getByText('Adopted')).toBeInTheDocument();
    expect(screen.getByText('Other / pending')).toBeInTheDocument();
  });

  test('ProgressChart draws and has a data table', async () => {
    const user = userEvent.setup();
    const { track } = renderWithStore(
      <ProgressChart
        rows={[
          { label: 'Introduced', short: 'Intro', t: T0, until: T0 + 10 * DAY, reached: true, kind: 'stage', tip },
          { label: 'Committee', short: 'Cmte', t: T0 + 10 * DAY, until: T0 + 20 * DAY, reached: true, kind: 'stage', tip },
          { label: 'Passed House', short: 'House', t: null, reached: false, kind: 'stage' },
          { label: 'Became law', short: 'Law', t: null, reached: false, kind: 'law' },
        ]}
        actions={[{ t: T0, texts: ['Introduced'] }, { t: T0 + 10 * DAY, texts: ['Referred', 'Marked up'] }]}
        amendments={[{ t: T0 + 5 * DAY, outcome: 'Adopted', label: 'S.Amdt. 1', text: 'x' }]}
      />,
    );
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(await table(user, track, 'bill-progress')).toBeInTheDocument();
  });

  test('SupportChart draws with events and renders nothing without', async () => {
    const user = userEvent.setup();
    const events = [
      { t: T0, party: 'D' as const, delta: 1 as const, name: 'A (sponsor)' },
      { t: T0 + 3 * DAY, party: 'R' as const, delta: 1 as const, name: 'B' },
      { t: T0 + 9 * DAY, party: 'D' as const, delta: -1 as const, name: 'A' },
    ];
    const { container, rerender, track } = renderWithStore(<SupportChart events={events} start={T0} end={T0 + 30 * DAY} />);
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(container.querySelector('.chart-legend')).not.toBeNull();
    expect(await table(user, track, 'bill-support')).toBeInTheDocument();
    rerender(<SupportChart events={[]} start={T0} end={T0} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('VoteChart picks a roll call and has a data table', async () => {
    const user = userEvent.setup();
    const onSelect = jest.fn();
    const { track } = renderWithStore(
      <VoteChart
        onSelect={onSelect}
        votes={[
          { label: 'House #1', short: 'Jan 1', date: '2024-01-01', question: 'On passage', result: 'Passed', parties: { D: { yes: 100, no: 100 }, R: { yes: 200, no: 5 } } },
          { label: 'Senate #2', short: 'Jan 2', date: '2024-01-02', question: 'On passage', result: 'Failed', parties: { D: { yes: 0, no: 0 }, I: { yes: 1, no: 1 } } },
        ]}
      />,
    );
    const marks = screen.getByRole('img').querySelectorAll('[style*="cursor"]');
    expect(marks.length).toBeGreaterThan(0);
    open(marks[0], track, 'bill-votes', onSelect);
    expect(onSelect).toHaveBeenCalledWith(expect.any(Number));
    expect(await table(user, track, 'bill-votes')).toBeInTheDocument();
  });
});

describe('Browse charts', () => {
  test('PartyMap with and without a legend', async () => {
    const onSelect = jest.fn();
    const points = [
      { d: 0.9, r: 0.9, passed: true, tip },
      { d: 0.1, r: 0.8, passed: false, tip },
    ];
    const user = userEvent.setup();
    const { container, rerender, track } = renderWithStore(<PartyMap points={points} onSelect={onSelect} label="Map" />);
    expect(screen.getByRole('img', { name: 'Map' })).toBeInTheDocument();
    expect(container.querySelector('.chart-legend')).not.toBeNull();
    open(clickable(), track, 'party-map', onSelect);
    expect(onSelect).toHaveBeenCalled();
    expect(await table(user, track, 'party-map')).toBeInTheDocument();
    rerender(<PartyMap points={points} onSelect={onSelect} legend={null} />);
    expect(container.querySelector('.chart-legend')).toBeNull();
  });

  test('MarginBars', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    const { track } = renderWithStore(<MarginBars bars={[{ t: T0, margin: 30, color: 'var(--yes)', tip }, { t: T0 + 5 * DAY, margin: -12, color: 'var(--no)', tip }]} onSelect={onSelect} />);
    open(clickable(), track, 'vote-margins', onSelect);
    expect(onSelect).toHaveBeenCalled();
    expect(await table(user, track, 'vote-margins')).toBeInTheDocument();
  });

  test('BarRows: buttons when pickable, text otherwise; the selected row is pressed', async () => {
    const onPick = jest.fn();
    const user = userEvent.setup();
    const rows = [
      { key: 'a', label: 'Alpha', n: 10, color: 'red', note: 'note' },
      { key: 'b', label: 'Beta', n: 0, color: 'blue' },
    ];
    const { rerender } = render(<BarRows rows={rows} selected="a" onPick={onPick} max={20} />);
    expect(screen.getByRole('button', { name: 'Alpha' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Beta' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Beta' }));
    expect(onPick).toHaveBeenCalledWith('b');
    expect(screen.getByText('note')).toBeInTheDocument();
    rerender(<BarRows rows={rows} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Alpha')).toBeInTheDocument();
  });

  test('ShareBar draws a segment per row', () => {
    const { container } = render(<ShareBar rows={[{ key: 'a', label: 'A', n: 3, color: 'red' }, { key: 'b', label: 'B', n: 1, color: 'blue' }]} />);
    const spans = container.querySelectorAll('.breakdown span');
    expect(spans[0]).toHaveStyle({ width: '75%' });
    expect(spans[1]).toHaveStyle({ width: '25%' });
  });

  test('MarginsChart', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    const { track } = renderWithStore(
      <MarginsChart
        start={T0}
        end={T0 + 60 * DAY}
        onSelect={onSelect}
        votes={[
          { t: T0 + 5 * DAY, margin: 20, kind: 'confirm', passed: true, tip },
          { t: T0 + 20 * DAY, margin: -4, kind: 'cloture', passed: false, tip },
        ]}
      />,
    );
    open(clickable(), track, 'nomination-votes', onSelect);
    expect(onSelect).toHaveBeenCalled();
    expect(await table(user, track, 'nomination-votes')).toBeInTheDocument();
  });

  test('CalendarHeatmap', async () => {
    const onPick = jest.fn();
    const user = userEvent.setup();
    const days = new Map([[T0 + 2 * DAY, [{ title: 'Hearing' }]], [T0 + 3 * DAY, [{ title: 'A' }, { title: 'B' }, { title: 'C' }, { title: 'D' }, { title: 'E' }]]]);
    const { container, track } = renderWithStore(<CalendarHeatmap strips={[{ name: 'House', days }, { name: 'Senate', days: new Map() }]} start={T0} weeks={8} today={T0 + 4 * DAY} onPick={onPick} />);
    expect(container).toHaveTextContent('Fewer');
    expect(container).toHaveTextContent('More');
    open(clickable(), track, 'meeting-calendar', onPick);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ strip: 'House' }));
    expect(await table(user, track, 'meeting-calendar')).toBeInTheDocument();
  });

  test('RecordChart', async () => {
    const onSelect = jest.fn();
    const user = userEvent.setup();
    const { track } = renderWithStore(<RecordChart onSelect={onSelect} issues={[{ label: 'Vol 170 No 1', short: '1', pages: { senate: 10, house: 20, ext: 5, digest: 3 }, tip }, { label: 'Vol 170 No 2', short: '2', pages: { senate: 0, house: 0, ext: 0, digest: 0 }, tip }]} />);
    open(clickable(), track, 'record-pages', onSelect);
    expect(onSelect).toHaveBeenCalled();
    expect(await table(user, track, 'record-pages')).toBeInTheDocument();
  });

  test('Treemap', async () => {
    const onPick = jest.fn();
    const user = userEvent.setup();
    const { track } = renderWithStore(
      <Treemap
        selected="health"
        onPick={onPick}
        height={200}
        label="Policy areas"
        tiles={[
          { key: 'health', name: 'Health', n: 50, tip, split: { D: 20, R: 20, I: 10 } },
          { key: 'tax', name: 'Taxation', n: 30, tip },
          { key: 'defense', name: 'Defense', n: 10, tip, split: { D: 0, R: 0, I: 0 } },
        ]}
      />,
    );
    expect(screen.getByRole('img', { name: 'Policy areas' })).toBeInTheDocument();
    open(clickable(), track, 'policy-areas', onPick);
    expect(onPick).toHaveBeenCalled();
    expect(await table(user, track, 'policy-areas')).toBeInTheDocument();
  });

  test('MonthBars and CongressBars', async () => {
    const user = userEvent.setup();
    const { unmount, track } = renderWithStore(<MonthBars months={[{ t: T0, n: 3 }, { t: T0 + 31 * DAY, n: 0 }, { t: T0 + 60 * DAY, n: 9 }]} />);
    expect(screen.getByRole('img')).toBeInTheDocument();
    // Its marks do nothing, so a click sends nothing.
    screen.getByRole('img').querySelectorAll('*').forEach((mark) => fireEvent.click(mark));
    expect(track).not.toHaveBeenCalled();
    expect(await table(user, track, 'bills-by-month')).toBeInTheDocument();
    unmount();

    const onPick = jest.fn();
    const rows = [{ congress: 117, n: 4 }, { congress: 118, n: 6 }];
    const { rerender, track: congressTrack } = renderWithStore(<CongressBars rows={rows} onPick={onPick} />);
    open(clickable(), congressTrack, 'bills-by-congress', onPick);
    expect(onPick).toHaveBeenCalledWith(expect.any(Number));
    rerender(<CongressBars rows={rows} />);
    expect(screen.getByRole('img').querySelector('[style*="cursor"]')).toBeNull();
    congressTrack.mockClear();
    screen.getByRole('img').querySelectorAll('*').forEach((mark) => fireEvent.click(mark));
    expect(congressTrack).not.toHaveBeenCalled();
    expect(await table(user, congressTrack, 'bills-by-congress')).toBeInTheDocument();
  });
});
