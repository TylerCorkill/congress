import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, LinkButton } from './Button';

const meta = {
  title: 'Interactive/Button',
  component: Button,
  args: { children: 'Copy link', variant: 'secondary', isDisabled: false },
  argTypes: { variant: { control: 'inline-radio', options: ['secondary', 'primary', 'quiet'] } },
  parameters: {
    docs: {
      description: {
        component:
          'React Aria `Button`. **Keyboard:** Tab focuses it (ring on keyboard focus only), Space or Enter presses it. Disabled buttons leave the tab order. Use one `primary` per view.',
      },
    },
  },
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Secondary: Story = {};
export const Primary: Story = { args: { variant: 'primary', children: 'Open on congress.gov' } };
export const Quiet: Story = { args: { variant: 'quiet', children: 'Hide chart' } };
export const Disabled: Story = { args: { variant: 'primary', isDisabled: true, children: 'Loading…' } };
export const DisabledSecondary: Story = { args: { isDisabled: true } };
export const DisabledQuiet: Story = { args: { variant: 'quiet', isDisabled: true, children: 'Hide chart' } };

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button variant="primary">Open on congress.gov</Button>
      <Button>Copy link</Button>
      <Button variant="quiet">Hide chart</Button>
      <Button variant="primary" isDisabled>
        Disabled
      </Button>
      <Button isDisabled>Disabled</Button>
      <Button variant="quiet" isDisabled>
        Disabled
      </Button>
    </div>
  ),
};

export const Link: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2.5">
      <LinkButton href="#bills">← Previous</LinkButton>
      <LinkButton isDisabled>Next →</LinkButton>
      <LinkButton href="https://www.congress.gov" target="_blank" rel="noopener">
        PDF ↗
      </LinkButton>
    </div>
  ),
  parameters: {
    docs: { description: { story: '`LinkButton` is a React Aria `Link`: Enter follows it; internal hrefs go through the app router (`RouterProvider`).' } },
  },
};
