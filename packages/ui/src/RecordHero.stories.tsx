import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { RecordHero } from './RecordHero';

// Titles of exactly 48, 49, 95 and 96 characters: the edges of the three sizes.
const AT_48 = 'Farm, Food, and National Security Act of 2026 II';
const AT_49 = 'Farm, Food, and National Security Act of 2026 III';
const AT_95 = 'Providing for congressional disapproval of the rule on emissions from heavy-duty diesel engines';
const AT_96 = 'Providing for congressional disapproval of the rule on emissions from heavy duty diesel vehicles';

const actions = (
  <>
    <Button>Copy link</Button>
    <Button>Open on congress.gov</Button>
  </>
);

const meta = {
  title: 'Presentational/RecordHero',
  component: RecordHero,
  args: { number: 'House vote 355', title: 'Farm, Food, and National Security Act of 2026', status: 'The House passed it 376 to 43 on December 11.' },
  parameters: {
    layout: 'fullscreen',
    docs: { description: { component: 'The dark band a record page opens with. The title is `display` up to 48 characters, `display-md` up to 95, then `display-sm`. Controls in it take an on-masthead focus ring.' } },
  },
} satisfies Meta<typeof RecordHero>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Short: Story = {};
export const WithActions: Story = { args: { actions } };
export const NoStatus: Story = { args: { status: undefined, title: AT_48 } };
export const NumberAndTitleOnly: Story = { args: { status: undefined, actions: undefined } };
export const NoNumber: Story = { args: { number: undefined, title: 'House vote 355', status: undefined } };
export const Long: Story = { args: { number: 'Senate vote 274', title: AT_49 } };
export const LongAt95: Story = { args: { number: 'S.J. Res. 61', title: AT_95, actions } };
export const VeryLong: Story = { args: { number: 'H.J. Res. 88', title: AT_96, actions } };
