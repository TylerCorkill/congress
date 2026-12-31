import type { Meta, StoryObj } from '@storybook/react-vite';
import { VoteTotals } from './VoteTotals';

const meta = {
  title: 'Presentational/VoteTotals',
  component: VoteTotals,
  args: { yes: 376, no: 43 },
  parameters: {
    docs: {
      description: {
        component:
          "A roll call's two counts over a bar: Yes on the left, No on the right, each with its word. The bar shows yes and no only; a side with no votes has no sliver, and with none it is an empty track. `compact` is for list rows. The bar is hidden from screen readers. Not interactive.",
      },
    },
  },
} satisfies Meta<typeof VoteTotals>;
export default meta;
type Story = StoryObj<typeof meta>;

export const House355: Story = {};
export const Compact: Story = { args: { compact: true } };
export const Unanimous: Story = { args: { yes: 435, no: 0 } };
export const AllNo: Story = { args: { yes: 0, no: 99 } };
export const NoneCast: Story = { args: { yes: 0, no: 0 } };
