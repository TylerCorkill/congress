import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProgressSteps } from './ProgressSteps';
import type { ProgressStep } from './ProgressSteps.types';

const bill: ProgressStep[] = [
  { label: 'Introduced', date: 'Dec 9, 2026', done: true },
  { label: 'Committee', date: 'Dec 9, 2026', done: true },
  { label: 'Passed House', date: 'Dec 11, 2026', done: true },
  { label: 'Passed Senate', done: false },
  { label: 'To President', done: false },
  { label: 'Law', done: false },
];

const meta = {
  title: 'Presentational/ProgressSteps',
  component: ProgressSteps,
  args: { steps: bill },
  parameters: {
    docs: {
      description: {
        component:
          'The stages of a bill: one under another under 700px, in a row from there. A reached step has a dark bar, a bold name and its date ("Date not recorded" without one); the others say "Not yet". Where a veto or a failed vote stopped the line, the step is named for it. Not interactive.',
      },
    },
  },
} satisfies Meta<typeof ProgressSteps>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SixSteps: Story = {};
export const ThreeSteps: Story = { args: { steps: bill.slice(0, 3) } };
export const FourSteps: Story = { args: { steps: bill.slice(0, 4) } };
export const DateUnknown: Story = { args: { steps: bill.map((s) => (s.label === 'Committee' ? { ...s, date: undefined } : s)) } };
export const Vetoed: Story = {
  args: {
    steps: [...bill.slice(0, 3), { label: 'Passed Senate', date: 'Dec 14, 2026', done: true }, { label: 'To President', date: 'Dec 15, 2026', done: true }, { label: 'Vetoed', date: 'Dec 23, 2026', done: false, halted: true }],
  },
};
export const Failed: Story = { args: { steps: [...bill.slice(0, 2), { label: 'Failed', done: false, halted: true }, ...bill.slice(3)] } };
export const NotStarted: Story = { args: { steps: bill.map((s) => ({ label: s.label, done: false })) } };
