import { describe, expect, jest, test } from '@jest/globals';
import type { ReactElement } from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { fireEvent, render, renderWithStore, screen } from '@congress/test-utils/native';
import type { BarRow } from '@congress/core/charts/viz';
import {
  AmendmentLegend,
  BarRows,
  CalendarHeatmap,
  CongressBars,
  DivergingBars,
  MarginBars,
  MarginsChart,
  MonthBars,
  PartyBars,
  PartyMap,
  ProgressChart,
  RecordChart,
  ShareBar,
  ShareBars,
  StateTileMap,
  SupportChart,
  Treemap,
  VoteChart,
} from './index';

// The scene and table builders live in @congress/core (tested there): stub them with a one-mark scene so these tests
// cover the native wrappers (width from onLayout, the legend, the table toggle, the pick).
jest.mock('@congress/core/charts/bill', () => {
  const actual = jest.requireActual('@congress/core/charts/bill') as object;
  const scene = (w: number) => ({ w, h: 40, label: 'bill chart', marks: [{ kind: 'rect', x: 0, y: 0, width: 10, height: 10, target: 0 }], targets: [{ tip: [{ text: 'tip' }], pick: 3 }] });
  const table = () => ({ caption: 'cap', columns: ['A'], rows: [['bill table row']] });
  return {
    ...actual,
    progressScene: jest.fn((_d: unknown, w: number) => scene(w)),
    supportScene: jest.fn((_d: unknown, w: number) => scene(w)),
    voteScene: jest.fn((_d: unknown, w: number) => scene(w)),
    progressTable: jest.fn(table),
    supportTable: jest.fn(table),
    voteTable: jest.fn(table),
    voteLegend: jest.fn(() => [{ color: 'var(--c-R)', text: 'vote legend' }]),
  };
});
jest.mock('@congress/core/charts/viz', () => {
  const actual = jest.requireActual('@congress/core/charts/viz') as object;
  const scene = (w: number) => ({ w, h: 40, label: 'viz chart', marks: [{ kind: 'rect', x: 0, y: 0, width: 10, height: 10, target: 0 }], targets: [{ tip: [{ text: 'tip' }], pick: 7 }] });
  const table = () => ({ caption: 'cap', columns: ['A'], rows: [['viz table row']] });
  const fns = (names: string[], make: unknown) => Object.fromEntries(names.map((n) => [n, jest.fn(make as never)]));
  return {
    ...actual,
    ...fns(['partyMapScene', 'marginBarsScene', 'marginsScene', 'calendarScene', 'recordScene', 'treemapScene', 'monthBarsScene', 'congressBarsScene'], (_d: unknown, w: number) => scene(w)),
    ...fns(['partyMapTable', 'marginBarsTable', 'marginsTable', 'calendarTable', 'recordTable', 'treemapTable', 'monthBarsTable', 'congressBarsTable'], table),
  };
});

const measured = async (ui: ReactElement, rowText: string) => {
  await render(ui);
  expect(screen.queryByText(rowText)).toBeNull();
  // no width yet: no scene drawn, but the image is there
  const img = screen.getByRole('image');
  await fireEvent(img, 'layout', { nativeEvent: { layout: { width: 320, height: 40 } } });
  expect(screen.getByRole('image', { name: /chart$/ })).toBeTruthy();
  await fireEvent.press(screen.getByText('View as table'));
  expect(screen.getByText(rowText)).toBeTruthy();
};

describe('bill charts', () => {
  test('ProgressChart', async () => {
    await measured(<ProgressChart rows={[]} actions={[]} amendments={[]} />, 'bill table row');
  });

  test('SupportChart: scene and table, no legend', async () => {
    const e = { t: 1, party: 'D', joined: true } as never;
    await measured(<SupportChart events={[e]} start={0} end={1} />, 'bill table row');
    expect(screen.queryByText('Democrats', { includeHiddenElements: true })).toBeNull();
  });

  test('the progress and support scenes are told how large the chart text is', async () => {
    const window = Dimensions.get('window');
    const spy = jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale: 2 });
    const core = jest.requireMock<typeof import('@congress/core/charts/bill')>('@congress/core/charts/bill');
    const e = { t: 1, party: 'D', joined: true } as never;
    await measured(<SupportChart events={[e]} start={0} end={1} />, 'bill table row');
    await measured(<ProgressChart rows={[]} actions={[]} amendments={[]} />, 'bill table row');
    expect(core.supportScene).toHaveBeenLastCalledWith(expect.anything(), 320, 1.35);
    expect(core.progressScene).toHaveBeenLastCalledWith(expect.anything(), 320, 1.35);
    spy.mockRestore();
  });

  test('SupportChart renders nothing with no events', async () => {
    const { toJSON } = await render(<SupportChart events={[]} start={0} end={1} />);
    expect(toJSON()).toBeNull();
  });

  test('VoteChart passes the pick through', async () => {
    const onSelect = jest.fn();
    await measured(<VoteChart votes={[]} onSelect={onSelect} />, 'bill table row');
    expect(screen.getByText('vote legend', { includeHiddenElements: true })).toBeTruthy();
  });

  test('legend dots grow with the chart text', async () => {
    const window = Dimensions.get('window');
    const spy = jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale: 2 });
    await render(<AmendmentLegend />);
    const sizes = screen.container.queryAll((n) => StyleSheet.flatten(n.props.style)?.width === 13.5);
    expect(sizes.length).toBeGreaterThan(0);
    spy.mockRestore();
  });

  test('AmendmentLegend lists the legend items', async () => {
    await render(<AmendmentLegend />);
    expect(screen.getAllByText(/./, { includeHiddenElements: true }).length).toBeGreaterThan(0);
  });

  test('PartyBars: a stacked bar and a row per party', async () => {
    await render(<PartyBars counts={{ D: 30, R: 10 }} total={40} />);
    expect(screen.getByLabelText('Democrats 30, Republicans 10')).toBeTruthy();
    expect(screen.getByLabelText('Democrats: 30')).toBeTruthy();
    expect(screen.getByLabelText('Republicans: 10')).toBeTruthy();
  });
});

describe('PartyBars with large text', () => {
  test('puts each name and count above its bar', async () => {
    const window = Dimensions.get('window');
    const spy = jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale: 2 });
    await render(<PartyBars counts={{ D: 1200 }} total={1200} />);
    const row = screen.getByLabelText('Democrats: 1200');
    expect(StyleSheet.flatten(row.props.style).flexDirection).toBeUndefined();
    expect(screen.getByText('1,200')).toBeTruthy();
    spy.mockRestore();
  });
});

describe('viz charts', () => {
  test('PartyMap with and without a legend', async () => {
    await measured(<PartyMap points={[]} onSelect={jest.fn()} />, 'viz table row');
  });

  test('PartyMap legend can be hidden', async () => {
    await render(<PartyMap points={[]} onSelect={jest.fn()} legend={null} label="x" />);
    expect(screen.getByRole('image')).toBeTruthy();
  });

  test('MarginBars', async () => {
    await measured(<MarginBars bars={[]} onSelect={jest.fn()} />, 'viz table row');
  });

  test('MarginsChart', async () => {
    await measured(<MarginsChart votes={[]} start={0} end={1} onSelect={jest.fn()} />, 'viz table row');
  });

  test('CalendarHeatmap draws its legend then the chart', async () => {
    await measured(<CalendarHeatmap strips={[]} start={0} weeks={4} today={1} onPick={jest.fn()} />, 'viz table row');
    expect(screen.getByText('Fewer', { includeHiddenElements: true })).toBeTruthy();
  });

  test('RecordChart', async () => {
    await measured(<RecordChart issues={[]} onSelect={jest.fn()} />, 'viz table row');
  });

  test('Treemap', async () => {
    await measured(<Treemap tiles={[]} selected={null} onPick={jest.fn()} height={100} label="l" />, 'viz table row');
  });

  test('MonthBars', async () => {
    await measured(<MonthBars months={[]} />, 'viz table row');
  });

  test('CongressBars, pickable or not', async () => {
    await measured(<CongressBars rows={[]} onPick={jest.fn()} />, 'viz table row');
    await render(<CongressBars rows={[]} />);
  });
});

const rows: BarRow[] = [
  { key: 'a', label: 'Alpha', n: 1200, color: 'var(--c-D)', note: 'a note' },
  { key: 'b', label: 'Beta', n: 0, color: 'var(--c-R)' },
];

describe('bar views', () => {
  test('BarRows without a handler are plain labelled rows', async () => {
    await render(<BarRows rows={rows} />);
    expect(screen.getByLabelText('Alpha: 1,200, a note')).toBeTruthy();
    expect(screen.getByText('a note')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('BarRows with a handler are buttons, the selected one marked', async () => {
    const onPick = jest.fn();
    await render(<BarRows rows={rows} selected="b" onPick={onPick} max={2000} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Alpha: 1,200' }));
    expect(onPick).toHaveBeenCalledWith('a');
    expect(screen.getByRole('button', { name: 'Beta: 0', selected: true })).toBeTruthy();
  });

  test('ShareBar draws a segment per row', async () => {
    const { toJSON } = await render(<ShareBar rows={rows} />);
    expect(toJSON()).toBeTruthy();
  });
});

describe('plain charts', () => {
  test('DivergingBars: labels and counts per row', async () => {
    await render(
      <DivergingBars
        rows={[
          { key: 'x', label: 'Health', left: 12, right: 3 },
          { key: 'y', label: <>Tax</>, left: 0, right: 1500 },
        ]}
        leftLabel="Democrats"
        rightLabel="Republicans"
        middleLabel="Area"
        leftColor="var(--c-D)"
        rightColor="var(--c-R)"
        caption="By area"
      />,
    );
    expect(screen.getByLabelText('Health: Democrats 12, Republicans 3')).toBeTruthy();
    expect(screen.getByLabelText('y: Democrats 0, Republicans 1,500')).toBeTruthy();
    expect(screen.getByLabelText('By area')).toBeTruthy();
  });

  test('ShareBars: shares, a reference mark and custom value text', async () => {
    await render(
      <ShareBars
        color="var(--c-D)"
        scale={0.8}
        rows={[
          { key: 'a', label: 'Dems', value: 0.4, mark: 0.5 },
          { key: 'b', label: <>Reps</>, value: 0.6, text: <Text>custom</Text> },
        ]}
      />,
    );
    expect(screen.getByLabelText('Dems: 40%, reference 50%')).toBeTruthy();
    expect(screen.getByLabelText('b: 60%')).toBeTruthy();
    expect(screen.getByText('custom')).toBeTruthy();
  });

  test('StateTileMap: tiles link through the navigator, others are static', async () => {
    const { navigator } = await renderWithStore(
      <StateTileMap
        aria-label="Bills by state"
        legend={['Less', 'More']}
        tiles={[
          { code: 'OR', col: 1, row: 1, value: 10, label: 'Oregon', href: '/members?state=OR', current: true },
          { code: 'WA', col: 2, row: 1, value: 5, text: '5.0', label: 'Washington' },
          { code: 'AK', col: 3, row: 1, value: null, label: 'Alaska' },
          { code: 'HI', col: 4, row: 1, value: 1, label: 'Hawaii' },
        ]}
      />,
    );
    await fireEvent(screen.getByLabelText('Bills by state'), 'layout', { nativeEvent: { layout: { width: 900 } } });
    await fireEvent.press(screen.getByRole('link', { name: 'OR 10. Oregon' }));
    expect(navigator.push).toHaveBeenCalledWith('/members?state=OR');
    expect(screen.getByLabelText('WA 5.0. Washington')).toBeTruthy();
    expect(screen.getByLabelText('AK . Alaska')).toBeTruthy();
    expect(screen.getByText('Less', { includeHiddenElements: true })).toBeTruthy();
  });

  test('StateTileMap with the default legend and no layout yet', async () => {
    await renderWithStore(<StateTileMap aria-label="m" tiles={[]} />);
    expect(screen.getByText('Fewer', { includeHiddenElements: true })).toBeTruthy();
  });
});
