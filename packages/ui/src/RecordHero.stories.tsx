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

// A made-up stand-in for a member's portrait (4:5), with no network.
const PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="250"><rect width="200" height="250" fill="#6f7482"/><circle cx="100" cy="100" r="46" fill="#d9dade"/><path d="M30 250c0-90 140-90 140 0z" fill="#d9dade"/></svg>',
)}`;
const member = {
  number: 'Representative, Texas district 19',
  title: 'Jodey C. Arrington',
  status: 'Republican, in the House since 2017',
  portrait: { url: PICTURE, name: 'Jodey C. Arrington' },
};
const phone = { viewport: { value: 'mobile1', isRotated: false } };

const meta = {
  title: 'Presentational/RecordHero',
  component: RecordHero,
  args: { number: 'House vote 355', title: 'Farm, Food, and National Security Act of 2026', status: 'The House passed it 376 to 43 on December 11.' },
  parameters: {
    layout: 'fullscreen',
    docs: { description: { component: 'The dark band a record page opens with. The title is `display` up to 48 characters, `display-md` up to 95, then `display-sm`. Controls in it take an on-masthead focus ring. A `portrait` sits beside the text from 700px and above it on a phone; without one, or when it fails, the band is the centred one.' } },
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
export const Portrait: Story = { args: member };
export const PortraitPhone: Story = { args: member, globals: phone };
export const PortraitWithActions: Story = { args: { ...member, actions: <Button>Open on congress.gov</Button> } };
export const NoPortrait: Story = { args: { ...member, portrait: { name: member.title } } };
export const NoPortraitPhone: Story = { args: NoPortrait.args, globals: phone };
export const FailedPortrait: Story = { args: { ...member, portrait: { url: 'data:image/png;base64,AAAA', name: member.title } } };
export const FailedPortraitPhone: Story = { args: FailedPortrait.args, globals: phone };
export const PortraitLongName: Story = { args: { ...member, title: 'Maria Guadalupe Alexandra Fernandez-Montgomery de la Cruz III', portrait: { url: PICTURE, name: 'a made-up member' } } };
export const PortraitLongNamePhone: Story = { args: PortraitLongName.args, globals: phone };
