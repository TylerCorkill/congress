import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox, Switch } from './Checkbox';

const meta = {
  title: 'Interactive/Checkbox',
  component: Checkbox,
  args: { children: 'Only bills with votes' },
  parameters: {
    docs: {
      description: {
        component: 'React Aria `Checkbox` and `Switch`. **Keyboard:** Tab focuses (ring on the box), Space toggles. Clicking the label toggles too.',
      },
    },
  },
} satisfies Meta<typeof Checkbox>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Checked: Story = { args: { defaultSelected: true } };
export const Indeterminate: Story = { args: { isIndeterminate: true, children: 'Some committees' } };
export const Disabled: Story = { args: { isDisabled: true, defaultSelected: true } };

export const Switches: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <Switch>Check the watchlist on open</Switch>
      <Switch defaultSelected>Show supporter counts</Switch>
      <Switch isDisabled>Needs an API key</Switch>
    </div>
  ),
};
