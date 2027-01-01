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
  text: `${sharePct(Number(value))} vs ${sharePct(Number(mark))}`,
}));

const meta = {
  title: 'Charts/ShareBars',
  component: ShareBars,
  args: { rows: party, color: 'var(--dem)', lineNote: 'The line marks half.' },
  parameters: {
    docs: {
      description: {
        component:
          'Shares (0 to 1) as square bars, each with an optional reference tick (`mark`) that a legend explains (`lineNote`, with the same tick; `barLabel` names the bars when the line compares them with others). `scale` is the share a full bar stands for, so small shares can still be compared. A party’s color only for a party’s share; `mark` otherwise. The numbers are text; the bars are hidden from screen readers. A share above 0 shows at least 2px; 0 draws no bar. In a box under 36rem the bar drops under its label. Not interactive. Sample data.',
      },
    },
  },
} satisfies Meta<typeof ShareBars>;
export default meta;
type Story = StoryObj<typeof meta>;

export const HalfLine: Story = {};

export const Comparison: Story = {
  args: { rows: compare, color: 'var(--mark)', scale: 0.2, barLabel: 'Oregon', lineNote: 'The line marks the share for the whole Congress.' },
};

export const NoMarks: Story = {
  args: { rows: party.map((r) => ({ ...r, mark: undefined })), color: 'var(--rep)' },
};

export const TinyAndZero: Story = {
  args: {
    rows: [
      { key: 'tiny', label: 'Animals', value: 0.002, mark: 0.5 },
      { key: 'zero', label: 'Native Americans', value: 0, mark: 0.5 },
      ...party.slice(0, 2),
    ],
  },
};

export const LongName: Story = {
  args: {
    rows: [{ key: 'long', label: 'Science, Technology, Communications and Intergovernmental Relations of the Territories', value: 0.57, mark: 0.5 }, ...party.slice(0, 2)],
  },
};

export const InAColumn: Story = {
  render: (args) => (
    <div className="max-w-[520px]">
      <ShareBars {...args} />
    </div>
  ),
};
