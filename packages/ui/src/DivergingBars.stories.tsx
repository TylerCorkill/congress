import type { Meta, StoryObj } from '@storybook/react-vite';
import { DivergingBars } from './DivergingBars';

// Sample counts, not real data.
const rows = [
  ['Health', 760, 540],
  ['Armed Forces and National Security', 430, 535],
  ['Taxation', 430, 470],
  ['Government Operations and Politics', 420, 430],
  ['Crime and Law Enforcement', 315, 395],
  ['International Affairs', 300, 340],
  ['Public Lands and Natural Resources', 230, 370],
  ['Education', 320, 195],
].map(([label, left, right]) => ({ key: String(label), label, left: Number(left), right: Number(right) }));

const meta = {
  title: 'Charts/DivergingBars',
  component: DivergingBars,
  args: {
    rows,
    leftLabel: 'Democrats',
    rightLabel: 'Republicans',
    middleLabel: 'Policy area',
    leftColor: 'var(--c-D)',
    rightColor: 'var(--c-R)',
    caption: 'Bills sponsored by Democrats and Republicans in the largest policy areas',
  },
  parameters: {
    docs: {
      description: {
        component:
          'Two counts per row, back to back from a middle label column, on one shared scale (the largest count on either side). A `<table>`: screen readers read each row as label plus both numbers, and the bars are decoration. Below 540px it scrolls inside its box. Not interactive. Sample data.',
      },
    },
  },
} satisfies Meta<typeof DivergingBars>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Narrow: Story = {
  render: (args) => (
    <div className="max-w-[360px] rounded-card border border-line p-3">
      <DivergingBars {...args} />
    </div>
  ),
};

export const WithZeros: Story = {
  args: { rows: [...rows.slice(0, 3), { key: 'none', label: 'Native Americans', left: 0, right: 12 }] },
};
