import type { Meta, StoryObj } from '@storybook/react-vite';
import { Loading, ProgressBar, Spinner } from './ProgressBar';

const meta = {
  title: 'Interactive/ProgressBar',
  component: ProgressBar,
  args: { label: 'Counting supporters…', value: 12, max: 50, valueLabel: '12 of 50' },
  parameters: {
    docs: {
      description: {
        component: 'React Aria `ProgressBar` (`role="progressbar"`). `Loading` and `Spinner` are indeterminate; `Loading` replaces the old `.spinner`, its message names it.',
      },
    },
  },
} satisfies Meta<typeof ProgressBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Determinate: Story = { render: (args) => <ProgressBar {...args} className="max-w-sm" /> };
export const LoadingMessage: Story = { render: () => <Loading msg="Loading bills…" /> };
export const SpinnerOnly: Story = { render: () => <Spinner label="Loading members" /> };
