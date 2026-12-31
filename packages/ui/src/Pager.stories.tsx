import type { Meta, StoryObj } from '@storybook/react-vite';
import { Pager } from './Pager';

const meta = {
  title: 'Interactive/Pager',
  component: Pager,
  args: { offset: 40, size: 20, total: 20650, hrefFor: (o: number) => `#offset=${o}` },
  parameters: {
    docs: {
      description: {
        component:
          '"Page 3 of 1,033" with "Previous page" and "Next page" text links that keep the scroll position. A link with nowhere to go is left out, and nothing renders when everything fits on one page. Takes the same `offset`, `size`, `total` and `hrefFor` as `Pagination`. **Keyboard:** Tab moves through the links.',
      },
    },
  },
} satisfies Meta<typeof Pager>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Middle: Story = {};
export const FirstPage: Story = { args: { offset: 0 } };
export const LastPage: Story = { args: { offset: 20640 } };
export const NewerOlder: Story = { args: { labels: ['Newer', 'Older'] } };
export const PastTheEnd: Story = { args: { offset: 40000 } };
