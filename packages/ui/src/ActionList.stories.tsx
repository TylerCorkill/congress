import type { Meta, StoryObj } from '@storybook/react-vite';
import { ActionList } from './ActionList';
import type { ListAction } from './ActionList.types';

// "How it got here" on the Bill mocks.
const actions: ListAction[] = [
  { date: 'Dec 11, 2026', text: 'A motion to limit debate on taking up the bill was filed.' },
  { date: 'Dec 11, 2026', text: 'Passed the House, 376 to 43.' },
  { date: 'Dec 10, 2026', text: 'The House agreed to rules for debating the bill.' },
  { date: 'Dec 9, 2026', text: 'Introduced by Glenn Thompson of Pennsylvania.' },
];

const meta = {
  title: 'Presentational/ActionList',
  component: ActionList,
  args: { actions },
  parameters: {
    docs: {
      description: {
        component:
          'What happened, newest first, as an ordered list: a date and a sentence, then the official wording when it differs, the chamber and extras. Stacked under 700px. Only links a caller puts in a row take focus.',
      },
    },
  },
} satisfies Meta<typeof ActionList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const HowItGotHere: Story = {};
export const Extras: Story = {
  args: {
    actions: [
      {
        date: 'Dec 11, 2026',
        text: 'Passed the House, 376 to 43.',
        official: 'On passage Passed by the Yeas and Nays: 376 - 43 (Roll no. 355). (text: CR H7123-7140)',
        chamber: 'House',
        meta: 'Committee on Agriculture',
      },
      { date: 'Dec 9, 2026', text: 'Referred to the committee.', chamber: 'House' },
    ],
  },
};
export const Links: Story = {
  args: {
    actions: [
      {
        date: 'Dec 9, 2026',
        text: (
          <>
            The House <a href="#vote">passed it, 376 to 43</a>.
          </>
        ),
        meta: <a href="#committee">Committee on Agriculture</a>,
      },
    ],
  },
};
export const LongWording: Story = {
  args: {
    actions: [{ date: 'Dec 9, 2026', text: 'CRPT-119hrpt1234567890-pt2-errata-supplemental-views-of-the-minority was filed.', official: actions[2].text as string }],
  },
};
export const One: Story = { args: { actions: actions.slice(0, 1) } };
