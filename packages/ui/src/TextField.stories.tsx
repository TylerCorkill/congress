import type { Meta, StoryObj } from '@storybook/react-vite';
import { SearchField, TextField } from './TextField';

const meta = {
  title: 'Interactive/TextField',
  component: TextField,
  args: { label: 'Go to bill', placeholder: 'e.g. HR 1, S. 5', size: 12 },
  parameters: {
    docs: {
      description: {
        component:
          'React Aria `TextField` and `SearchField`; replace `.field` inputs. The label is a real `<label>`; without one pass `aria-label`. **SearchField:** Escape clears it, and the "Clear" button clears it too.',
      },
    },
  },
} satisfies Meta<typeof TextField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithDescription: Story = { args: { label: 'Bioguide ID', placeholder: 'e.g. P000197', description: 'The ID in a member’s congress.gov URL.' } };
export const Disabled: Story = { args: { isDisabled: true, defaultValue: 'HR 3684' } };
export const Wide: Story = {
  args: { label: 'Filter this page', placeholder: 'Search titles, sponsors, actions…', size: undefined, className: 'max-w-md', inputClassName: 'w-full' },
};

export const Navy: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-4 bg-navy p-4">
      <SearchField tone="navy" aria-label="Search records" placeholder="H.R. 3684, a member, or a congress.gov link" />
      <SearchField tone="navy" label="Search" defaultValue="HR 3684" />
      <SearchField tone="navy" label="Search" defaultValue="HR 3684" isDisabled />
    </div>
  ),
};

export const DisabledSearch: Story = { render: () => <SearchField label="Articles" defaultValue="Senate" isDisabled className="max-w-md" /> };

export const Search: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <SearchField aria-label="Find a member or state" placeholder="Find a member or state…" />
      <SearchField label="Articles" placeholder="Find an article…" defaultValue="Senate" />
    </div>
  ),
};
