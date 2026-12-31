import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { BarList } from './BarList';
import type { BarItem, BarListProps } from './BarList.types';

// "What they work on" from the Member mocks.
const items: BarItem[] = [
  ['Taxation', 10],
  ['Health', 7],
  ['Foreign Trade and International Finance', 6],
  ['Immigration', 6],
  ['Economics and Public Finance', 5],
  ['Armed Forces and National Security', 5],
  ['Public Lands and Natural Resources', 4],
].map(([label, value]) => ({ id: String(label), label: String(label), value: Number(value) }));

const meta = {
  title: 'Presentational/BarList',
  component: BarList,
  args: { label: 'Bills by policy area', items },
  parameters: {
    docs: {
      description: {
        component:
          'Counts as horizontal bars from one zero line, under their labels and numbers. Rows are plain, links, or (with `onSelect`) on/off choices: Tab reaches each, Enter or Space turns one on or off, and at most one is on.',
      },
    },
  },
} satisfies Meta<typeof BarList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Plain: Story = {};
export const Links: Story = { args: { items: items.map((i) => ({ ...i, href: `#${i.value}` })) } };
export const Chosen: Story = { args: { selected: 'Health', onSelect: () => {} } };

function Choosing(props: BarListProps) {
  const [selected, setSelected] = useState<string | null>(null);
  return <BarList {...props} selected={selected} onSelect={setSelected} />;
}
export const Choosable: Story = { render: (args) => <Choosing {...args} /> };

export const EdgeValues: Story = {
  args: {
    items: [
      { id: 'a', label: 'A label long enough that it has to wrap onto a second line in a narrow column, and then some more of it', value: 20654 },
      { id: 'b', label: 'One', value: 1 },
      { id: 'c', label: 'None', value: 0 },
    ],
  },
};
// A note under each bar; a row with nothing in it can't be chosen.
export const Notes: Story = {
  render: (args) => <Choosing {...args} />,
  args: {
    label: 'Where they stand',
    items: [
      { id: 'a', label: 'Confirmed', value: 1840, note: 'median 90 days to confirm' },
      { id: 'b', label: 'In committee', value: 126, note: 'median 120 days waiting' },
      { id: 'c', label: 'Withdrawn', value: 0, disabled: true },
    ],
  },
};
export const OneRow: Story = { args: { items: items.slice(0, 1) } };
