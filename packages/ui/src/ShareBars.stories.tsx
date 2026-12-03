import type { Meta, StoryObj } from '@storybook/react-vite';
import { ShareBars, sharePct } from './ShareBars';

// Sample shares, not real data.
const party = [
  ['Environmental Protection', 0.66],
  ['Labor and Employment', 0.63],
  ['Education', 0.62],
  ['Health', 0.58],
  ['Taxation', 0.48],
  ['Immigration', 0.4],
  ['Public Lands and Natural Resources', 0.38],
].map(([label, value]) => ({ key: String(label), label, value: Number(value), mark: 0.5 }));

const compare = [
  ['Public Lands and Natural Resources', 0.14, 0.05],
  ['Health', 0.12, 0.11],
  ['Taxation', 0.1, 0.08],
  ['Agriculture and Food', 0.07, 0.03],
  ['Environmental Protection', 0.06, 0.03],
].map(([label, value, mark]) => ({
  key: String(label),
  label,
  value: Number(value),
  mark: Number(mark),
  text: (
    <>
      <b className="font-semibold text-ink">{sharePct(Number(value))}</b> vs {sharePct(Number(mark))}
    </>
  ),
}));

const meta = {
  title: 'Charts/ShareBars',
  component: ShareBars,
  args: { rows: party, color: 'var(--c-D)' },
  parameters: {
    docs: {
      description: {
        component:
          'Shares (0 to 1) as bars, each with an optional reference tick (`mark`). `scale` is the share a full bar stands for, so small shares can still be compared. The numbers are text; the bars are hidden from screen readers. On phones the bar drops under its label. Not interactive. Sample data.',
      },
    },
  },
} satisfies Meta<typeof ShareBars>;
export default meta;
type Story = StoryObj<typeof meta>;

export const HalfLine: Story = {};

export const AgainstABaseline: Story = {
  args: { rows: compare, color: 'var(--accent)', scale: 0.2 },
};

export const NoMarks: Story = {
  args: { rows: party.map((r) => ({ ...r, mark: undefined })), color: 'var(--c-R)' },
};
