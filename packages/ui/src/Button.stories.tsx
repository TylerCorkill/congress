import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button, LinkButton, ToggleButton } from './Button';

const meta = {
  title: 'Interactive/Button',
  component: Button,
  args: { children: 'Open on congress.gov', variant: 'secondary', isDisabled: false },
  argTypes: { variant: { control: 'inline-radio', options: ['secondary', 'primary', 'tracked', 'quiet'] } },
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
export const Primary: Story = { args: { variant: 'primary', children: 'Track this bill' } };
export const Tracked: Story = { args: { variant: 'tracked', children: 'Tracking' } };
export const Quiet: Story = { args: { variant: 'quiet', children: '✓ Seen' } };
export const Disabled: Story = { args: { variant: 'primary', isDisabled: true, children: 'Checking…' } };

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button variant="primary">Track this bill</Button>
      <Button variant="tracked">Tracking</Button>
      <Button>Open on congress.gov</Button>
      <Button variant="quiet">✓ Seen</Button>
      <Button variant="primary" isDisabled>
        Disabled
      </Button>
    </div>
  ),
};

export const Link: Story = {
  render: () => (
    <div className="flex gap-2.5">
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

function ToggleDemo() {
  const [on, setOn] = useState(false);
  const [star, setStar] = useState(true);
  return (
    <div className="flex items-center gap-2.5">
      <ToggleButton isSelected={on} onChange={setOn}>
        {on ? '★ Tracking' : '☆ Track bill'}
      </ToggleButton>
      <ToggleButton variant="icon" aria-label="Track this bill" isSelected={star} onChange={setStar}>
        {star ? '★' : '☆'}
      </ToggleButton>
    </div>
  );
}

export const Toggle: Story = {
  render: () => <ToggleDemo />,
  parameters: {
    docs: { description: { story: '`ToggleButton` sets `aria-pressed`. `button`: primary when off, tracked when on. `icon`: gold when on.' } },
  },
};
