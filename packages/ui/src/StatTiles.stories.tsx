import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatTiles, type StatTile } from './StatTiles';

// Sample counts, not real data.
const four: StatTile[] = [
  { label: 'Bills and resolutions', value: 20654 },
  { label: 'Members who introduced one', value: 539 },
  { label: 'Passed a chamber', value: 1284 },
  { label: 'Became law', value: 112 },
];
const open: StatTile[] = [
  { label: 'Bills referred', value: 4211, href: '#bills' },
  { label: 'Communications', value: 890, href: '#communications' },
  { label: 'Nominations', value: 5602, href: '#nominations' },
  { label: 'Reports', value: 37, href: '#reports' },
];

const meta = {
  title: 'Charts/StatTiles',
  component: StatTiles,
  args: { items: four },
  parameters: {
    docs: {
      description: {
        component:
          'The large counts a page opens with: the number in serif over its label, a line over each, no card. One to four: four across from 700px (fewer keep a quarter each), two on a phone, one when a phone’s text is large. A tile with `href` or `onPress` has an underlined label, and the whole tile can be pressed: **Tab** reaches it, **Enter** (or **Space** for `onPress`) opens it. A definition list, so each count is read with its label. Sample data.',
      },
    },
  },
} satisfies Meta<typeof StatTiles>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Four: Story = {};
export const One: Story = { args: { items: four.slice(0, 1) } };
export const Two: Story = { args: { items: four.slice(0, 2) } };
export const Three: Story = { args: { items: four.slice(0, 3) } };
export const LongLabelAndLargeNumber: Story = {
  args: {
    items: [
      { label: 'Executive communications and presidential messages referred to the committee', value: 1234567 },
      { label: 'Reports', value: 'About 40' },
    ],
  },
};
export const Zeros: Story = {
  args: { items: four.map((i) => ({ ...i, value: 0 })) },
};
export const Opening: Story = { args: { items: open } };
export const Pressing: Story = { args: { items: open.slice(0, 3).map((i) => ({ label: i.label, value: i.value, onPress: () => {} })) } };
