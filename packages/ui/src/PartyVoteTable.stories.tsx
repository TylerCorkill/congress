import type { Meta, StoryObj } from '@storybook/react-vite';
import { PartyVoteTable } from './PartyVoteTable';
import type { PartyVote } from './PartyVoteTable.types';

// House roll call 355 of the 119th Congress.
const house: PartyVote[] = [
  { party: 'D', yes: 207, no: 0, notVoting: 6 },
  { party: 'I', yes: 1, no: 0, notVoting: 0 },
  { party: 'R', yes: 168, no: 43, notVoting: 6 },
];

const meta = {
  title: 'Presentational/PartyVoteTable',
  component: PartyVoteTable,
  args: { parties: house },
  parameters: {
    docs: {
      description: {
        component:
          'How each party voted, with a Total row. The larger party (counting those not voting) comes first, Republicans on a tie; a Present column appears only when someone voted present. A table with column and row headers; not interactive.',
      },
    },
  },
} satisfies Meta<typeof PartyVoteTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const House355: Story = {};
export const WithPresent: Story = {
  args: { parties: [house[0], { ...house[2], present: 2 }, house[1]] },
};
export const OneParty: Story = { args: { parties: [house[2]] } };
export const Tie: Story = {
  args: {
    parties: [
      { party: 'D', yes: 50, no: 0, notVoting: 0 },
      { party: 'R', yes: 0, no: 50, notVoting: 0 },
    ],
  },
};
