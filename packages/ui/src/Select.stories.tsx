import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { screen, userEvent, within } from 'storybook/test';
import { ComboBox, Select, type Option } from './Select';

const meta = {
  title: 'Interactive/Select',
  component: Select,
  parameters: {
    docs: {
      description: {
        component:
          'React Aria `Select` and `ComboBox` with a `Popover` + `ListBox`; replace the native `<select>` filters. **Keyboard (Select):** Space, Enter or ↑/↓ open it, typing jumps to a match, Enter selects, Escape closes. **Keyboard (ComboBox):** type to filter, ↓ opens, Enter selects, Escape restores. `\'\'` is a valid option id (an "All" choice).',
      },
    },
  },
} satisfies Meta<typeof Select>;
export default meta;
type Story = StoryObj<typeof meta>;

const congresses: Option<string>[] = [119, 118, 117, 116].map((c) => ({ id: String(c), label: `${c}th Congress` }));
const types: Option<string>[] = [
  { id: '', label: 'All bills & resolutions' },
  { id: 'law', label: 'Became law' },
  { id: 'hr', label: 'H.R. (House bills)' },
  { id: 's', label: 'S. (Senate bills)' },
];
const sorts: Option<string>[] = [
  { id: 'updated', label: 'Recently updated' },
  { id: 'introduced', label: 'Newest introduced' },
  { id: 'supporters', label: 'Most supporters (needs API key)', disabled: true },
];
const states: Option<string>[] = [
  ['AL', 'Alabama'],
  ['AK', 'Alaska'],
  ['AZ', 'Arizona'],
  ['CA', 'California'],
  ['NY', 'New York'],
  ['OR', 'Oregon'],
  ['TX', 'Texas'],
  ['WA', 'Washington'],
].map(([id, label]) => ({ id, label }));

function SelectDemo({ label, options, initial, placeholder, isDisabled }: { label: string; options: Option<string>[]; initial: string | null; placeholder?: string; isDisabled?: boolean }) {
  const [v, setV] = useState(initial);
  return <Select label={label} options={options} value={v} onChange={setV} placeholder={placeholder} isDisabled={isDisabled} className="w-64" />;
}

const args = { options: congresses, value: '119', onChange: () => {} };

export const Default: Story = { args, render: () => <SelectDemo label="Congress" options={congresses} initial="119" /> };
export const EmptyStringOption: Story = { args, render: () => <SelectDemo label="Type" options={types} initial="" /> };
export const Placeholder: Story = { args, render: () => <SelectDemo label="State" options={states} initial={null} placeholder="Choose a state…" /> };
export const DisabledOption: Story = { args, render: () => <SelectDemo label="Sort" options={sorts} initial="updated" /> };
export const Disabled: Story = { args, render: () => <SelectDemo label="Congress" options={congresses} initial="119" isDisabled /> };

export const FilterBar: Story = {
  args,
  render: () => (
    <div className="flex flex-wrap items-end gap-3">
      <SelectDemo label="Congress" options={congresses} initial="119" />
      <SelectDemo label="Type" options={types} initial="" />
      <SelectDemo label="Sort" options={sorts} initial="updated" />
    </div>
  ),
};

function ComboDemo() {
  const [v, setV] = useState<string | null>('OR');
  return <ComboBox label="State" options={states} value={v} onChange={setV} placeholder="Type a state…" className="w-64" />;
}
export const Combo: Story = { args, render: () => <ComboDemo /> };
export const ComboNoMatches: Story = {
  args,
  render: () => <ComboDemo />,
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole('combobox', { name: /State/ });
    await userEvent.click(input);
    await userEvent.clear(input);
    await userEvent.type(input, 'zz');
    await screen.findByText('No matches');
  },
};
export const ComboDisabled: Story = { args, render: () => <ComboBox label="State" options={states} value="OR" onChange={() => {}} isDisabled className="w-64" /> };

export const Navy: Story = {
  args,
  render: () => (
    <div className="flex flex-wrap gap-3 bg-navy p-4">
      <Select tone="navy" label="Congress" options={congresses} value="119" onChange={() => {}} className="w-64" />
      <Select tone="navy" aria-label="State" options={states} value={null} onChange={() => {}} placeholder="Choose a state…" className="w-64" />
    </div>
  ),
};

const long: Option<string>[] = [
  { id: 'a', label: 'All committees' },
  { id: 'b', label: 'Committee on Commerce, Science, and Transportation: Subcommittee on Consumer Protection, Technology, and Data Privacy' },
  { id: 'c', label: 'Committee on the Judiciary', disabled: true },
];
export const LongOption: Story = { args, render: () => <SelectDemo label="Committee" options={long} initial="b" /> };

export const OpenList: Story = {
  args,
  render: () => <SelectDemo label="Committee" options={long} initial="a" />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Committee/ }));
    await screen.findByRole('listbox');
  },
};
