import type { Meta, StoryObj } from '@storybook/react-vite';
import { DetailLayout, FactList, Frame, RecordSection } from './RecordPage';

const facts = [
  {
    label: 'Bill',
    value: (
      <a href="#bill" className="underline">
        H.R. 11270
      </a>
    ),
  },
  { label: 'Question', value: 'On passage' },
  { label: 'Result', value: 'Passed' },
  { label: 'Cosponsors', value: 0 },
  { label: 'Left out', value: '' },
];
const longFact = [
  { label: 'Question', value: 'On motion to suspend the rules and pass the bill, as amended, providing for the consideration of the Farm, Food, and National Security Act of 2026' },
  { label: 'Identifier', value: 'CRPT-119hrpt1234567890-pt2-errata-supplemental-views-of-the-minority' },
];

// Placeholder until the vote page brings the real table.
const table = (
  <table className="w-full text-caption">
    <thead>
      <tr className="border-b border-line text-left">
        <th>Party</th>
        <th>Yes</th>
        <th>No</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Republican</td>
        <td>168</td>
        <td>43</td>
      </tr>
      <tr>
        <td>Democratic</td>
        <td>207</td>
        <td>0</td>
      </tr>
    </tbody>
  </table>
);

const byParty = <Frame title="By party">{table}</Frame>;
const atAGlance = (
  <Frame title="At a glance">
    <FactList facts={facts} />
  </Frame>
);
const sections = (
  <>
    <RecordSection title="How the House voted" note="Every Democrat who voted said yes. One in five Republicans who voted said no.">
      <p className="m-0">376 yes, 43 no.</p>
    </RecordSection>
    <RecordSection title="How each member voted">
      <p className="m-0">431 members.</p>
    </RecordSection>
  </>
);

const meta = {
  title: 'Presentational/RecordPage',
  component: DetailLayout,
  args: {
    children: sections,
    aside: (
      <>
        {byParty}
        {atAGlance}
      </>
    ),
  },
  parameters: { docs: { description: { component: 'The pieces of a record page: `RecordSection`, `Frame`, `FactList` and `DetailLayout` (a 350px aside from 1100px; below it the frames drop under the sections, two across from 700px).' } } },
} satisfies Meta<typeof DetailLayout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Layout: Story = {};
export const OneFrame: Story = { args: { aside: atAGlance } };
export const NoAside: Story = { args: { aside: undefined } };
export const EmptyAside: Story = { args: { aside: <Frame title="Nothing to show">{null}</Frame> } };
export const Section: Story = {
  render: () => (
    <RecordSection title="How the House voted" note="A note under the heading.">
      <p className="m-0">The content follows with no card.</p>
    </RecordSection>
  ),
};
export const DoubleRuledFrame: Story = { render: () => <div className="max-w-sm">{byParty}</div> };
export const Facts: Story = { render: () => <div className="max-w-sm">{atAGlance}</div> };
export const LongFacts: Story = {
  render: () => (
    <Frame title="At a glance">
      <FactList facts={longFact} />
    </Frame>
  ),
};
