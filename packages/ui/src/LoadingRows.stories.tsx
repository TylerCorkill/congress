import type { Meta, StoryObj } from '@storybook/react-vite';
import { LoadingRows } from './LoadingRows';

const meta = {
  title: 'Presentational/LoadingRows',
  component: LoadingRows,
  args: { label: 'Loading bills' },
  parameters: {
    docs: {
      description: {
        component:
          'Still placeholder rows in the shape of a record list: one column under 700px, `128px 1fr 130px` from 700px, `150px 1fr 290px` from 1100px. The bars are hidden from screen readers; the label is a `status`.',
      },
    },
  },
} satisfies Meta<typeof LoadingRows>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Seven: Story = { args: { rows: 7, label: 'Loading members' } };
export const LabelOnly: Story = { args: { rows: 0, label: 'Loading the vote' } };
