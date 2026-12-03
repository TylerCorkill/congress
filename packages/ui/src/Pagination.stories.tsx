import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from './Card';
import { Pagination } from './Pagination';

const meta = {
  title: 'Interactive/Pagination',
  component: Pagination,
  args: { offset: 80, size: 20, total: 1234, hrefFor: (o: number) => `#offset=${o}` },
  decorators: [
    (Story) => (
      <Card className="max-w-4xl">
        <Story />
      </Card>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Range, Previous, page numbers, Next and an optional "Per page" select. The page links are `LinkButton`s, so every page has a shareable URL, and they keep the scroll position. A missing page is a disabled link; the current page is marked `aria-current="page"`. On phones the numbers and range hide and "Page N" shows between the buttons. Wrapped in `<nav aria-label="Pages">`. **Keyboard:** Tab moves through the links and the select.',
      },
    },
  },
} satisfies Meta<typeof Pagination>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Middle: Story = {};
export const FirstPage: Story = { args: { offset: 0 } };
export const LastPage: Story = { args: { offset: 1220 } };
export const PerPage: Story = { args: { sizes: [20, 50, 100], onSizeChange: () => {} } };
export const NewerOlder: Story = { args: { labels: ['Newer', 'Older'], numbered: false } };
export const Empty: Story = { args: { offset: 0, total: 0 } };
