import type { Meta, StoryObj } from '@storybook/react-vite';
import { StateTileMap, type StateTile } from './StateTileMap';

// The app's grid (STATE_GRID in @congress/core/fingerprint), with sample values.
const GRID: Record<string, [number, number]> = {
  AK: [1, 1], ME: [12, 1], VT: [11, 2], NH: [12, 2],
  WA: [2, 3], ID: [3, 3], MT: [4, 3], ND: [5, 3], MN: [6, 3], IL: [7, 3], WI: [8, 3], MI: [9, 3], NY: [10, 3], RI: [11, 3], MA: [12, 3],
  OR: [2, 4], NV: [3, 4], WY: [4, 4], SD: [5, 4], IA: [6, 4], IN: [7, 4], OH: [8, 4], PA: [9, 4], NJ: [10, 4], CT: [11, 4],
  CA: [2, 5], UT: [3, 5], CO: [4, 5], NE: [5, 5], MO: [6, 5], KY: [7, 5], WV: [8, 5], VA: [9, 5], MD: [10, 5], DE: [11, 5],
  AZ: [3, 6], NM: [4, 6], KS: [5, 6], AR: [6, 6], TN: [7, 6], NC: [8, 6], SC: [9, 6], DC: [10, 6],
  OK: [5, 7], LA: [6, 7], MS: [7, 7], AL: [8, 7], GA: [9, 7],
  HI: [1, 8], AS: [2, 8], GU: [3, 8], MP: [4, 8], TX: [5, 8], FL: [10, 8], PR: [11, 8], VI: [12, 8],
};
const NONE = new Set(['ID', 'WY', 'ND', 'SD', 'UT', 'OK', 'AR', 'WV']);
const sample = (code: string, i: number) => 14 + ((i * 37 + code.charCodeAt(0) * 7 + code.charCodeAt(1) * 3) % 21);

const tiles = (gaps = false): StateTile[] =>
  Object.entries(GRID).map(([code, [col, row]], i) => {
    const value = gaps && NONE.has(code) ? null : sample(code, i);
    return { code, col, row, value, label: `${code}: ${value == null ? 'no members in this party' : `${value} bills per member`}`, href: `#${code}` };
  });

const meta = {
  title: 'Charts/StateTileMap',
  component: StateTileMap,
  args: { tiles: tiles(), 'aria-label': 'Bills per member by state', unit: 'bills per member' },
  parameters: {
    docs: {
      description: {
        component:
          'One equal tile per state (and DC and the territories) on a 12 × 8 grid, in five neutral steps by rank, with a legend of the ranges (`unit` says what they count). 0 is a plain tile with its own entry; `value: null` draws a dash. Tiles with `href` are links through the app router (`routerOptions={{ scroll: false }}` keeps the scroll position): **Tab** moves from state to state in list order, **Enter** follows one. Each tile has its own `aria-label`; the grid is a list. `current` rings the chosen state. It fits the width; below 700px the numbers are only read. Sample data.',
      },
    },
  },
} satisfies Meta<typeof StateTileMap>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithGaps: Story = { args: { tiles: tiles(true) } };

/** Codes only, as on the phone fingerprint screen: the numbers are read and in the legend. */
export const NoNumbers: Story = { args: { numbers: false } };

export const Current: Story = { args: { tiles: tiles().map((t) => ({ ...t, current: t.code === 'OR' })) } };

export const NotLinked: Story = { args: { tiles: tiles().map((t) => ({ ...t, href: undefined })) } };

export const Zeros: Story = { args: { tiles: tiles().map((t) => (NONE.has(t.code) ? { ...t, value: 0, label: `${t.code}: no members` } : t)), unit: undefined } };

export const EqualValues: Story = { args: { tiles: tiles().map((t) => ({ ...t, value: 2 })) } };
