import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { ErrorBox, Notice } from './Notice';
import { Empty } from './layout';

const meta = {
  title: 'Presentational/Notice',
  component: Notice,
  args: { children: 'Status is inferred from bill actions.' },
  parameters: { docs: { description: { component: 'Server-safe building blocks: `Notice`, `ErrorBox`, and `Empty` for a list with nothing in it.' } } },
} satisfies Meta<typeof Notice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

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

export const Nothing: Story = { render: () => <Empty>No bills match.</Empty> };
