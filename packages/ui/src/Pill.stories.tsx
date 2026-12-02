import type { Meta, StoryObj } from '@storybook/react-vite';
import { Badge, Party, Pill, VoteTag } from './Pill';

const meta = {
  title: 'Presentational/Pill',
  component: Pill,
  args: { tone: 'neutral', children: 'In committee' },
  argTypes: { tone: { control: 'inline-radio', options: ['neutral', 'passed', 'president', 'law', 'bad'] } },
  parameters: {
    docs: { description: { component: 'Stage pills, party tags, vote tags and the unread badge. Party colors only mark party; vote colors only mark votes.' } },
  },
} satisfies Meta<typeof Pill>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const StageTones: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Pill>In committee</Pill>
      <Pill tone="passed">Passed House</Pill>
      <Pill tone="president">To President</Pill>
      <Pill tone="law">Became law</Pill>
      <Pill tone="bad">Vetoed</Pill>
    </div>
  ),
};

export const Parties: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Party party="Democratic">D-OR</Party>
      <Party party="Republican">R-TX</Party>
      <Party party="Independent">I-VT</Party>
      <Party party="D" />
    </div>
  ),
};

export const Votes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <VoteTag vote="Yes" />
      <VoteTag vote="No" />
      <VoteTag vote="Present" />
      <VoteTag vote="Not Voting" />
    </div>
  ),
};

export const Badges: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <span>
        Watchlist <Badge>3</Badge>
      </span>
      <Badge>updated</Badge>
    </div>
  ),
};
