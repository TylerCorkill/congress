import type { Meta, StoryObj } from '@storybook/react-vite';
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
      <h1 className="font-serif text-display">Infrastructure Investment and Jobs Act</h1>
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
  render: () => (
    <div className="flex max-w-xl flex-col gap-3">
      <Notice tone="warning">
        <strong>Demo key.</strong> Detail lookups are off until a CONGRESS_API_KEY is set.
      </Notice>
      <Notice tone="info">Status is inferred from bill actions.</Notice>
      <Notice tone="success">Watchlist checked: 2 bills updated.</Notice>
      <Notice tone="danger">Could not update the watchlist.</Notice>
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
