import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button, LinkButton, ToggleButton } from './Button';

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

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button variant="primary">Open on congress.gov</Button>
      <Button>Copy link</Button>
      <Button variant="quiet">Hide chart</Button>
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
  const [icon, setIcon] = useState(true);
  return (
    <div className="flex items-center gap-2.5">
      <ToggleButton isSelected={on} onChange={setOn}>
        Crossed party
      </ToggleButton>
      <ToggleButton variant="icon" aria-label="Show chart" isSelected={icon} onChange={setIcon}>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-[1.6]">
          <path d="M2 14h12M4 12V8M8 12V4M12 12V6" />
        </svg>
      </ToggleButton>
    </div>
  );
}

export const Toggle: Story = {
  render: () => <ToggleDemo />,
  parameters: {
    docs: { description: { story: '`ToggleButton` sets `aria-pressed`. `button`: secondary when off, accent-soft when on. `icon`: accent when on.' } },
  },
};
