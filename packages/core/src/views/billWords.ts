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
