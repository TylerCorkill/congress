import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { SegmentedControl } from './SegmentedControl';

const meta = {
  title: 'Interactive/SegmentedControl',
  component: SegmentedControl,
  parameters: {
    docs: {
      description: {
        component:
          'React Aria `ToggleButtonGroup` in single selection; replaces the old `Seg` / `.seg`. **Keyboard:** Tab moves into the group, ←/→ move between options, Space or Enter selects. One option is always selected. Needs an `aria-label`.',
      },
    },
  },
} satisfies Meta<typeof SegmentedControl>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo({ options, initial, label, className }: { options: [string, string][]; initial: string; label: string; className?: string }) {
  const [v, setV] = useState(initial);
  return <SegmentedControl aria-label={label} options={options} value={v} onChange={setV} className={className} />;
}

const chambers: [string, string][] = [
  ['both', 'Both'],
  ['house', 'House'],
  ['senate', 'Senate'],
];

export const Default: Story = {
  args: { 'aria-label': 'Chamber', options: chambers, value: 'both', onChange: () => {} },
  render: () => <Demo label="Chamber" options={chambers} initial="both" />,
};

export const WithCounts: Story = {
  args: Default.args,
  render: () => (
    <Demo
      label="Show"
      initial="All"
      options={[
        ['All', 'All (219)'],
        ['Yes', 'Yes (220)'],
        ['No', 'No (213)'],
        ['Not Voting', 'Not Voting (2)'],
      ]}
    />
  ),
};

export const Wrapping: Story = {
  args: Default.args,
  render: () => (
    <div className="max-w-xs">
      <Demo
        label="Split by"
        className="flex-wrap"
        initial="stage"
        options={[
          ['stage', 'Stage'],
          ['org', 'Organization'],
          ['month', 'Month received'],
          ['wait', 'Days waiting'],
        ]}
      />
    </div>
  ),
};
