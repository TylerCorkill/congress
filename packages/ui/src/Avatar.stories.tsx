import type { Meta, StoryObj } from '@storybook/react-vite';
import { Avatar } from './Avatar';

const meta = {
  title: 'Presentational/Avatar',
  component: Avatar,
  args: { name: 'Sen. Merkley, Jeff', size: 'md' },
  argTypes: { size: { control: 'inline-radio', options: ['md', 'lg'] } },
  parameters: {
    docs: { description: { component: 'Member photo; falls back to initials with no photo or a broken one. Decorative: the name is always next to it.' } },
  },
} satisfies Meta<typeof Avatar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Initials: Story = {};
export const Large: Story = { args: { size: 'lg', name: 'Rep. DeFazio, Peter A.' } };
export const BrokenPhoto: Story = { args: { url: '/missing-photo.jpg' } };
export const Photo: Story = { args: { url: 'https://unitedstates.github.io/images/congress/225x275/M001176.jpg' } };
