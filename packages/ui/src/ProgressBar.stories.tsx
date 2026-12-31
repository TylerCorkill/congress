import type { Meta, StoryObj } from '@storybook/react-vite';
import { Loading, ProgressBar, Spinner } from './ProgressBar';

const meta = {
  title: 'Interactive/ProgressBar',
  component: ProgressBar,
  args: { label: 'Counting supporters…', value: 12, max: 50, valueLabel: '12 of 50' },
  parameters: {
    docs: {
      description: {
        component: 'React Aria `ProgressBar` (`role="progressbar"`). `Loading` and `Spinner` are indeterminate and still: each is its words in `muted` text (nothing spins); `Loading`’s message names it.',
      },
    },
  },
} satisfies Meta<typeof ProgressBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Determinate: Story = { render: (args) => <ProgressBar {...args} className="max-w-sm" /> };
export const Empty: Story = { args: { value: 0, valueLabel: '0 of 50' }, render: Determinate.render };
export const Complete: Story = { args: { value: 50, valueLabel: '50 of 50' }, render: Determinate.render };
export const LoadingMessage: Story = { render: () => <Loading msg="Loading bills…" /> };
export const SpinnerOnly: Story = { render: () => <Spinner label="Loading members" /> };
