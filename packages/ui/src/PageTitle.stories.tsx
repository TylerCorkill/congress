import type { Meta, StoryObj } from '@storybook/react-vite';
import { PageTitle } from './PageTitle';

const meta = {
  title: 'Presentational/PageTitle',
  component: PageTitle,
  args: { title: 'Nominations', intro: 'Judges, ambassadors, officials and officers the President has named, and what the Senate did.' },
  parameters: {
    docs: { description: { component: 'What a list page opens with: the page’s one h1 in large serif and a sentence on what it holds. Nothing to focus.' } },
  },
} satisfies Meta<typeof PageTitle>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LongTitle: Story = { args: { title: 'Senate communications and reporting requirements' } };
export const WithoutIntro: Story = { args: { intro: undefined } };
