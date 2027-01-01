// The words of the bill page's sections and frames that both apps draw and views/bill.ts
// doesn't have (web views/bill/{story,frames}.tsx, native screens/bill/{story,frames}.tsx).

export const SUMMARY_FAILED = 'The summary could not be loaded';
export const VOTES_FAILED = 'The votes could not be loaded';
export const ACTIONS_FAILED = 'The actions could not be loaded';
/** The loading rows' label for a section, by its title. */
export const sectionLoading = (title: string) => `Loading \u201c${title}\u201d`;
export const OFFICIAL_ROLL_CALL = 'Open the official roll call';
export const YES_SHARE_TITLE = 'Yes share by party';
export const YES_SHARE_NOTE = 'Of members voting Yes or No, in date order';
/** What the demo-key notice names in the chart's place. */
export const YES_SHARE_CHART = 'The Yes share by party chart';
export const LOADING_ROLL_CALLS = 'Loading roll calls\u2026';
export const AT_A_GLANCE = 'At a glance';
export const RELATED_RECORDS = 'Related records';

/** The section the bill page's five tabs sit in. */
export const MORE_ABOUT = 'More about this bill';
export const SHOW_COSPONSORS = 'Show cosponsors';
export const FROM_CRS = 'From the Congressional Research Service.';
/** What each of the five tabs says while loading, when that fails and when it has nothing. */
export const BILL_TAB_WORDS = {
  cosponsors: { loading: 'Loading cosponsors\u2026', failed: 'Cosponsors didn\u2019t load', empty: 'No cosponsors.' },
  amendments: { loading: 'Loading amendments\u2026', failed: 'Amendments didn\u2019t load', empty: 'No amendments.' },
  summaries: {
    loading: 'Loading summaries\u2026',
    failed: 'Summaries didn\u2019t load',
    empty: 'No CRS summary yet. Summaries are written by the Congressional Research Service and often lag introduction by weeks.',
  },
  text: { loading: 'Loading text versions\u2026', failed: 'Text versions didn\u2019t load', empty: 'No text published yet.' },
  related: { loading: 'Loading related bills\u2026', failed: 'Related bills didn\u2019t load', empty: 'No related bills.' },
};
