import type { Meta, StoryObj } from '@storybook/react-vite';
import { CountList } from './CountList';
import { Frame } from './RecordPage';

const meta = {
  title: 'Presentational/CountList',
  component: CountList,
  args: {
    counts: [
      { label: 'Introduced', value: 20654 },
      { label: 'Became law', value: 162 },
    ],
  },
  parameters: { docs: { description: { component: 'Labels with serif numbers, a line over each, for use inside a `Frame`. A description list; numbers are written with commas. Nothing without counts.' } } },
} satisfies Meta<typeof CountList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ZeroAndLongLabel: Story = {
  args: {
    counts: [
      { label: 'Bills, joint resolutions and other measures introduced in both chambers', value: 1234567 },
      { label: 'Became law', value: 0 },
    ],
  },
};
export const InAFrame: Story = {
  render: (args) => (
    <div className="max-w-sm">
      <Frame title="This Congress so far">
        <CountList {...args} />
      </Frame>
    </div>
  ),
};
