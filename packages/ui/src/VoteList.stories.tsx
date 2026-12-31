import type { Meta, StoryObj } from '@storybook/react-vite';
import { VoteList } from './VoteList';
import type { ListVote } from './VoteList.types';

const vote = (number: string, date: string, title: string, question: string, measure: string, yes: number, no: number, result: string): ListVote => ({
  key: number,
  number,
  date,
  title,
  question,
  ...(measure ? { measure, measureHref: `#${measure}` } : {}),
  yes,
  no,
  result,
  href: `#${number}`,
  testID: 'vote-row',
});

const house = vote('House vote 355', 'Dec 11', 'Farm, Food, and National Security Act of 2026', 'On Passage', 'H.R. 11270', 376, 43, 'Passed');
const senate = vote('Senate vote 303', 'Dec 11', 'Further Continuing Appropriations and Extensions Act, 2027', 'On the Cloture Motion', 'H.R. 1520', 85, 14, 'Cloture Motion Agreed to');

// The first rows of the Votes mocks.
const latest: ListVote[] = [
  vote(
    'Senate vote 306',
    'Dec 11',
    'James Cody Hiland, of Arkansas, to be United States Circuit Judge for the Eighth Circuit',
    'On the Cloture Motion',
    '',
    51,
    41,
    'Cloture Motion Agreed to',
  ),
  vote('Senate vote 305', 'Dec 11', 'Further Continuing Appropriations and Extensions Act, 2027', 'On the Motion', 'H.R. 1520', 82, 14, 'Motion Agreed to'),
  senate,
  house,
  vote('House vote 347', 'Dec 10', 'On Motion to Adjourn', 'On Motion to Adjourn', '', 12, 343, 'Failed'),
];

const meta = {
  title: 'Presentational/VoteList',
  component: VoteList,
  args: { votes: latest },
  parameters: {
    docs: {
      description: {
        component:
          'Roll calls as a plain list: number and date, title over the question and measure, then the yes and no counts over their bar and the official result. The title and the measure are the only links, so Tab goes title, measure, next title, and Enter follows. Stacked under 700px, three columns above.',
      },
    },
  },
} satisfies Meta<typeof VoteList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Latest: Story = {};
export const House: Story = { args: { votes: [house] } };
export const Senate: Story = { args: { votes: [senate] } };
export const Tie: Story = { args: { votes: [{ ...senate, yes: 50, no: 50, result: 'Motion Rejected' }] } };
export const Lopsided: Story = { args: { votes: [{ ...house, yes: 428, no: 1 }] } };
export const LongTitle: Story = {
  args: {
    votes: [
      {
        ...house,
        number: 'House vote 353',
        title:
          'Providing for consideration of the bill (H.R. 11270) to provide for the reform and continuation of agricultural and other programs of the Department of Agriculture through fiscal year 2031, and for other purposes, CRPT-119hrpt1234567890-pt2-errata',
      },
    ],
  },
};
export const TotalsPending: Story = { args: { votes: [{ ...house, yes: undefined, no: undefined, totalsPending: true }, senate] } };
export const NoTotals: Story = {
  args: {
    votes: [
      { ...house, key: 'a', yes: undefined, no: undefined, noTotalsReason: 'House tallies need an API key.' },
      { ...senate, key: 'b', yes: 0, no: 0 },
    ],
  },
};
export const LoadingRow: Story = { args: { votes: [{ key: 'l', number: 'House vote 355', date: 'Dec 11', loading: true }, senate] } };
export const Sparse: Story = { args: { votes: [{ key: 's', number: 'House vote 1', title: 'Election of the Speaker' }] } };
export const Stacked: Story = { args: { stacked: true, votes: latest.slice(0, 2) } };
