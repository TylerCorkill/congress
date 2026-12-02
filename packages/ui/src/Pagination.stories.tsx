import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from './Card';
import { Pagination } from './Pagination';

const meta = {
  title: 'Interactive/Pagination',
  component: Pagination,
  args: { offset: 50, size: 50, total: 1234, hrefFor: (o: number) => `#offset=${o}` },
  decorators: [
    (Story) => (
      <Card className="max-w-2xl">
        <Story />
      </Card>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Previous / range / Next, as `LinkButton`s so every page has a shareable URL; replaces `Pager`. The links keep the scroll position. A missing page is a disabled link. Wrapped in `<nav aria-label="Pages">`.',
      },
    },
  },
} satisfies Meta<typeof Pagination>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Middle: Story = {};
export const FirstPage: Story = { args: { offset: 0 } };
export const LastPage: Story = { args: { offset: 1200 } };
export const NewerOlder: Story = { args: { labels: ['← Newer', 'Older →'] } };
export const Empty: Story = { args: { offset: 0, total: 0 } };
