import type { Meta, StoryObj } from '@storybook/react-vite';
import { screen, userEvent } from 'storybook/test';
import { Button, ToggleButton } from './Button';
import { Tooltip } from './Tooltip';

const meta = {
  title: 'Interactive/Tooltip',
  component: Tooltip,
  args: { content: 'Mark as seen', children: <Button variant="quiet">✓ Seen</Button> },
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'React Aria `TooltipTrigger`. Shows on hover after a delay and at once on keyboard focus; Escape hides it. The trigger must be a React Aria control. Chart tooltips stay custom (`components/charts/tooltip.tsx`).',
      },
    },
  },
} satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const OnIconButton: Story = {
  args: {
    content: 'Stop tracking',
    children: (
      <ToggleButton variant="icon" aria-label="Track this bill" defaultSelected>
        ★
      </ToggleButton>
    ),
  },
};
export const Bottom: Story = { args: { placement: 'bottom', content: 'Loads the 500 most recently updated meetings' } };
export const Open: Story = {
  args: { delay: 0 },
  play: async () => {
    await userEvent.tab();
    await screen.findByRole('tooltip');
  },
};
