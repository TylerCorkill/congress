import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { RadioGroup } from './RadioGroup';

const meta = {
  title: 'Interactive/RadioGroup',
  component: RadioGroup,
  parameters: {
    docs: {
      description: {
        component:
          'React Aria `RadioGroup`: a visible label above two to six options, which wrap. Narrows a list; choosing applies at once. Counts are part of the option label ("All 431"). **Keyboard:** Tab enters at the selected option, the arrow keys move and select (web only).',
      },
    },
  },
} satisfies Meta<typeof RadioGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

function Demo({ label, options, initial }: { label: string; options: [string, string][]; initial: string }) {
  const [v, setV] = useState(initial);
  return <RadioGroup label={label} options={options} value={v} onChange={setV} />;
}

const show = (label: string, options: [string, string][], initial: string): Story => ({
  args: { label, options, value: initial, onChange: () => {} },
  render: () => <Demo label={label} options={options} initial={initial} />,
});

export const TwoOptions = show(
  'Chamber',
  [
    ['house', 'House'],
    ['senate', 'Senate'],
  ],
  'house',
);

export const WithCounts = show(
  'Show votes',
  [
    ['all', 'All 431'],
    ['yes', 'Yes 376'],
    ['no', 'No 43'],
    ['nv', 'Not voting 12'],
  ],
  'all',
);

/** '' is a valid key. */
export const EmptyKey = show(
  'Party',
  [
    ['', 'Any party'],
    ['D', 'Democrat'],
    ['R', 'Republican'],
  ],
  '',
);

export const LongLabels = show(
  'Show',
  [
    ['all', 'Every amendment that was offered on the floor of either chamber'],
    ['agreed', 'Only amendments that were agreed to by a recorded or voice vote'],
  ],
  'all',
);
