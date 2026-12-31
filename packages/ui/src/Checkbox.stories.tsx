import type { Meta, StoryObj } from '@storybook/react-vite';
import { Checkbox, Switch } from './Checkbox';

const meta = {
  title: 'Interactive/Checkbox',
  component: Checkbox,
  args: { children: 'Only bills with votes' },
  parameters: {
    docs: {
      description: {
        component: 'React Aria `Checkbox` and `Switch`. **Keyboard:** Tab focuses (ring on the box), Space toggles. Clicking the label toggles too. Disabled: a dashed outline, no fill, muted text.',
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
export const DisabledStates: Story = {
  render: () => (
    <div className="flex flex-col">
      <Checkbox isDisabled>Only bills with votes</Checkbox>
      <Checkbox isDisabled defaultSelected>
        Only bills with votes
      </Checkbox>
      <Checkbox isDisabled isIndeterminate>
        Some committees
      </Checkbox>
    </div>
  ),
};
export const WithoutText: Story = { args: { children: undefined, 'aria-label': 'Select every row' } };

export const Switches: Story = {
  render: () => (
    <div className="flex flex-col">
      <Switch>Show supporter counts</Switch>
      <Switch defaultSelected>Show supporter counts</Switch>
      <Switch isDisabled>Needs an API key</Switch>
      <Switch isDisabled defaultSelected>
        Needs an API key
      </Switch>
    </div>
  ),
};
