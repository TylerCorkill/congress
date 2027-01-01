import type { Meta, StoryObj } from '@storybook/react-vite';
import { PartySplit } from './PartySplit';

// Sample counts, not real data.
const meta = {
  title: 'Charts/PartySplit',
  component: PartySplit,
  args: { counts: { D: 269, R: 284, I: 3 } },
  parameters: {
    docs: {
      description: {
        component:
          'A 20px bar split by party (Democrats, Independents, Republicans) with the counts below it, largest first. A party with nobody has no segment or row; with nobody at all the bar is the border color. No frame or heading: put it in a `Frame`. The bar is hidden from screen readers; the counts are a list. Not interactive. Sample data.',
      },
    },
  },
} satisfies Meta<typeof PartySplit>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeParties: Story = {};

export const TwoParties: Story = { args: { counts: { D: 45, R: 53 } } };

export const OneParty: Story = { args: { counts: { D: 3 } } };

export const NoMembers: Story = { args: { counts: {} } };
