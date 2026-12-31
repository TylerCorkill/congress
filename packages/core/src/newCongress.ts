import { currentCongress, ordinal } from './format';

// For the first weeks of a Congress (it starts at noon Eastern on January 3 of an odd year)
// its lists are empty or nearly so. An empty list of the current Congress says that there is
// nothing yet, and leads to the one before.

export type PreviousLink = { label: string; href: string };

/** What an empty list says in words, with a way to what there is to read instead. */
export type NotYet = { words: string; previous: PreviousLink };

/**
 * Null unless `congress` is the current one. `what` is the plural in "congress.gov lists no
 * {what} for the 120th Congress yet.", and `href` gives the same page in another Congress.
 */
export function notYet(what: string, congress: number, href: (c: number) => string): NotYet | null {
  if (congress !== currentCongress()) return null;
  return {
    words: `congress.gov lists no ${what} for the ${ordinal(congress)} Congress yet.`,
    previous: previousCongress(congress, href),
  };
}

/** "See the 119th Congress", for the same page one Congress back. */
export const previousCongress = (congress: number, href: (c: number) => string): PreviousLink => ({
  label: `See the ${ordinal(congress - 1)} Congress`,
  href: href(congress - 1),
});
