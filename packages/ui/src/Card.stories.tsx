import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { Card, ErrorBox, Fact, Facts, Notice, Section } from './Card';
import { Empty } from './layout';

const meta = {
  title: 'Presentational/Card',
  component: Card,
  args: { padded: true, children: 'A surface panel: surface, border, 6px corners, shadow (none in dark).' },
  parameters: { docs: { description: { component: 'Server-safe building blocks: `Card`, `Section`, `Facts`/`Fact`, `Notice`, `ErrorBox`, `Empty`.' } } },
} satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const TitledSection: Story = {
  render: () => (
    <Section title="Committees" aside={<span className="text-small text-muted">3 committees</span>}>
      <p className="m-0">Transportation and Infrastructure · Ways and Means · Budget</p>
    </Section>
  ),
};

export const FactsRow: Story = {
  render: () => (
    <Card padded>
      <h1 className="font-serif text-display-sm">Infrastructure Investment and Jobs Act</h1>
      <Facts>
        <Fact name="Introduced">Jun 4, 2021</Fact>
        <Fact name="Cosponsors">0</Fact>
        <Fact name="Committees">2</Fact>
        <Fact name="Missing">{undefined}</Fact>
      </Facts>
    </Card>
  ),
};

export const Notices: Story = {
  parameters: {
    docs: {
      description: {
        story: 'No status colour: a bold title and a strong outline. `urgent` (or `tone="danger"`) makes it an alert, any other is a status. The action is an element you pass.',
      },
    },
  },
  render: () => (
    <div className="flex max-w-2xl flex-col gap-3">
      <Notice>Status is inferred from bill actions.</Notice>
      <Notice title="Demo key.">Limited to about 10 requests an hour, so counts and charts are off.</Notice>
      <Notice title="Text messages are not available yet" action={<Button>Read the summary</Button>}>
        The Government Publishing Office has not posted this version. It usually takes a day or two after a vote, and the summary is ready now.
      </Notice>
      <Notice urgent title="The vote did not load">
        congress.gov did not answer.
      </Notice>
      <Notice title="A title on its own" />
    </div>
  ),
};

export const Errors: Story = {
  render: () => (
    <div className="max-w-2xl">
      <ErrorBox>Request failed (429)</ErrorBox>
      <ErrorBox title="The bill did not load" action={<Button>Try again</Button>}>
        congress.gov did not answer. The rest of the site still works.
      </ErrorBox>
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div className="grid gap-3 md:grid-cols-2">
      <Card>
        <Empty>No bills match.</Empty>
      </Card>
      <Card>
        <ErrorBox>Request failed (429)</ErrorBox>
      </Card>
    </div>
  ),
};
