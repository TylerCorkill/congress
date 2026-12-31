import type { Meta, StoryObj } from '@storybook/react-vite';
import { LoadingRows } from './LoadingRows';
import { RecordList, RecordRow } from './RecordList';
import { DetailLayout, Frame } from './RecordPage';
import type { ListRecord } from './RecordList.types';

// The ten rows of the Bills mocks.
const bills: ListRecord[] = [
  ['H.R. 11270', 'Farm, Food, and National Security Act of 2026', 'Glenn Thompson (R-PA)', 'Passed House', 'Dec 11'],
  ['H.R. 1520', 'Further Continuing Appropriations and Extensions Act, 2027', 'Kat Cammack (R-FL)', 'To President', 'Dec 11'],
  ['H.R. 9237', 'Major Richard Star Take Care of America’s Veterans Act', 'Mike Bost (R-IL)', 'Passed Senate', 'Dec 11'],
  ['S. 3467', 'Virginia Graeme Baker Pool and Spa Safety Reauthorization Act', 'Amy Klobuchar (D-MN)', 'Passed Senate', 'Dec 11'],
  ['S. 3791', 'Regional Ocean Partnerships Reauthorization Act', 'Roger F. Wicker (R-MS)', 'Passed Senate', 'Dec 11'],
  ['H.R. 11235', 'Stop Insider Trading Act', 'Bryan Steil (R-WI)', 'Passed House', 'Dec 9'],
  ['H.R. 5235', 'Skills-Based Federal Contracting Act', 'Nancy Mace (R-SC)', 'Became law', 'Dec 9'],
  ['H.R. 185', 'Epstein Files Transparency Act II', 'James P. McGovern (D-MA)', 'To President', 'Dec 4'],
  ['S. 4407', 'CHATBOT Act', 'Ted Cruz (R-TX)', 'On Senate calendar', 'Dec 3'],
  ['H.R. 9385', 'PROTECT USA Act of 2026', 'Scott Fitzgerald (R-WI)', 'In committee', 'Sep 16'],
].map(([number, title, meta, status, date]) => ({ key: number, number, title, meta, status, date, href: `#${number}`, testID: 'bill-row' }));

const long =
  'To amend title 38, United States Code, to direct the Secretary of Veterans Affairs to carry out a program to provide for the concurrent receipt of retired pay and disability compensation, and for other purposes, including the identifier CRPT-119hrpt1234567890-pt2-errata-supplemental-views';

const sentences: ListRecord[] = [
  { ...bills[0], status: 'The House passed it, 376 to 43. It is now with the Senate.' },
  {
    ...bills[2],
    status:
      'Received in the Senate and read twice and referred to the Committee on Veterans’ Affairs, and in addition to the Committee on Armed Services, for a period to be subsequently determined by the Speaker, in each case for consideration of such provisions as fall within the jurisdiction of the committee concerned.',
  },
  { ...bills[6], status: 'It became law.' },
  { key: 'sparse', number: 'S. 12', title: 'A bill with nothing but a title' },
];

const meta = {
  title: 'Presentational/RecordList',
  component: RecordList,
  args: { records: bills },
  parameters: {
    docs: {
      description: {
        component:
          'Records as a plain list: number, title over a meta line, status in words and date. Only the title is a link, so Tab goes title to title (and into any links in meta or status), and Enter follows it. Stacked under 700px; four columns from 1100px; `sentence` puts the status under the meta line. Inside a `DetailLayout` with frames the columns are narrower.',
      },
    },
  },
} satisfies Meta<typeof RecordList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {};
export const Sentence: Story = { args: { records: sentences, statusLayout: 'sentence' } };
export const Sparse: Story = {
  args: {
    records: [
      { key: 'a', number: 'H.R. 1', title: 'Title only', href: '#a' },
      { key: 'b', number: 'H.R. 2', title: 'No meta or date', href: '#b', status: 'In committee' },
      { key: 'c', number: 'H.R. 3', title: 'No status', href: '#c', meta: 'Glenn Thompson (R-PA)', date: 'Dec 11' },
    ],
  },
};
export const LongTitle: Story = {
  args: { records: [{ ...bills[1], title: long, number: 'H.Con.Res.1234567890' }, bills[0]] },
};
export const NoLink: Story = { args: { records: [{ ...bills[0], href: undefined }] } };
export const Loading: Story = {
  args: { records: [{ ...bills[0], meta: undefined, loading: true }, { ...bills[1], meta: undefined, loading: true }, bills[2]] },
};
export const OneRow: Story = { args: { records: bills.slice(0, 1) } };
export const FiftyRows: Story = {
  args: { records: Array.from({ length: 50 }, (_, i) => ({ ...bills[i % bills.length], key: String(i) })) },
};
export const Stacked: Story = { args: { stacked: true, records: bills.slice(0, 3) } };

export const LinksInMetaAndStatus: Story = {
  args: {
    statusLayout: 'sentence',
    records: [
      {
        ...bills[0],
        meta: (
          <>
            Sponsored by <a href="#member">Glenn Thompson (R-PA)</a>
          </>
        ),
        status: (
          <>
            The House <a href="#vote">passed it, 376 to 43</a>.
          </>
        ),
      },
    ],
  },
};

export const SingleRow: Story = {
  render: () => (
    <ul className="m-0 list-none p-0">
      <RecordRow number="H.R. 11270" title="Farm, Food, and National Security Act of 2026" href="#bill" meta="Glenn Thompson (R-PA)" status="Passed House" date="Dec 11" />
    </ul>
  ),
};

/** Beside the frames of a record page the columns narrow from 1100px, the loading rows' too. */
export const BesideFrames: Story = {
  render: () => (
    <DetailLayout
      aside={
        <Frame title="At a glance">
          <p className="m-0">Since 2009</p>
        </Frame>
      }
    >
      <RecordList records={bills.slice(0, 3)} />
      <LoadingRows rows={1} label="Loading bills" />
    </DetailLayout>
  ),
};
