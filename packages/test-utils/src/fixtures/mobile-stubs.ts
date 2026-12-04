// Stand-ins for the mobile app's screen modules in route tests: every named export is a component that draws
// `testID="screen:<Name>"` with its props as JSON, so a test can see which screen a route rendered and with what.
//   jest.mock('~/screens/BillScreen', () => require('@congress/test-utils/fixtures/mobile-stubs').stubModule());
// `stubCharts(actual)` is the real `~/charts` module with every chart replaced by a button (`testID="chart:<Name>"`)
// that calls each function prop it was given (onPick/onSelect/onCongress) with a plausible argument, so a screen
// test can drive the chart callbacks without laying the SVG out. Frame helpers (`ChartBox`, `Legend`, ...) stay real.
//   jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));
export function stubCharts(actual: Record<string, unknown>, args: Record<string, unknown> = {}): Record<string, unknown> {
  /* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */
  const React = require('react');
  const { Pressable } = require('react-native');
  const charts = ['ProgressChart', 'SupportChart', 'VoteChart', 'PartyBars', 'BarRows', 'CalendarHeatmap', 'CongressBars', 'MarginBars', 'MarginsChart', 'MonthBars', 'PartyMap', 'RecordChart', 'Treemap'];
  const out: Record<string, unknown> = { ...actual };
  for (const name of charts) {
    out[name] = (props: Record<string, any>) =>
      React.createElement(Pressable, {
        testID: `chart:${name}`,
        accessibilityLabel: `chart ${name}`,
        onPress: () => {
          const arg = name in args ? args[name] : name === 'Treemap' ? 'Taxation' : name === 'CalendarHeatmap' ? { t: Date.now(), list: [], strip: 'House' } : name.includes('Congress') ? 119 : 0;
          for (const key of Object.keys(props)) {
            if (typeof props[key] !== 'function') continue;
            try {
              props[key](arg);
            } catch {
              // a made-up index past the end of the screen's data: nothing to open
            }
          }
        },
      });
  }
  return out;
}

export function stubModule(): Record<string, unknown> {
  /* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */
  const React = require('react');
  const { Text } = require('react-native');
  const cache: Record<string, any> = {};
  return new Proxy({ __esModule: true } as Record<string, unknown>, {
    get(target, name) {
      if (typeof name !== 'string' || name in target) return target[name as string];
      return (cache[name] ??= (props: Record<string, unknown>) => React.createElement(Text, { testID: `screen:${name}` }, JSON.stringify(props)));
    },
  });
}
