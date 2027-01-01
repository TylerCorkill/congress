// Which bill titles match a search, and in what order. It loads nothing: the server gives it a
// Congress's list (preparing it once, if it keeps it), a test gives it a few rows.
//
// A title matches when each word typed starts some word of it, in any order. Capitals, accents
// and punctuation don't count. The closest match (the newest title that begins with what was
// typed) goes first, and the rest follow by introduced date, newest first.

import { fold } from './text';

/** What a bill needs to be searched. */
export type TitledBill = {
  type: string;
  number: number | string;
  title?: string | null;
  /** "2026-07-23"; without one the bill sorts last. */
  introducedDate?: string | null;
};

export type TitleMatches<B> = {
  /** Every match, in order. */
  bills: B[];
  /** The first of them begins with what was typed. */
  closest: boolean;
};

/** Fewer letters or digits than this, in all, match nothing. */
export const TITLE_SEARCH_MIN = 3;

// The words of a title or a query, joined by single spaces: "The U.S.-Mexico Veterans’ Act of
// 2026" is "the us mexico veterans act of 2026".
const words = (s: string) => {
  // an apostrophe, straight or curly, joins what is round it: "veteran's" is "veterans"
  let text = fold(s).replace(/['\u2018\u2019\u02bb\u02bc]/g, '');
  // Dotted initials are one word: "u.s." is "us". The pattern is slow, and few titles need it.
  if (text.includes('.')) text = text.replace(INITIALS, (initials) => `${initials.replace(/\./g, '')} `);
  return (
    text
      // the digits of "1,000" are one word too
      .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
  );
};

const INITIALS = /(?<![\p{L}\p{N}])\p{L}(?:\.\p{L}(?![\p{L}\p{N}]))+\.?/gu;

const longEnough = (query: string) => query.replace(/ /g, '').length >= TITLE_SEARCH_MIN;

/** Whether a query says enough to search titles with. */
export const searchesTitles = (query: string) => longEnough(words(query));

// Newest first, then type A to Z and the highest number: never a different order on another run.
function byNewest(a: TitledBill, b: TitledBill) {
  const [x, y] = [a.introducedDate || '', b.introducedDate || ''];
  if (x !== y) return x < y ? 1 : -1;
  const [s, t] = [a.type.toLowerCase(), b.type.toLowerCase()];
  if (s !== t) return s < t ? -1 : 1;
  return Number(b.number) - Number(a.number);
}

const nothing = () => ({ bills: [], closest: false });

/**
 * Reads the titles and puts the bills in order, once, and gives the search over them: for a
 * list that is searched many times. A later change to `bills` is not seen.
 */
export function prepareTitles<B extends TitledBill>(bills: readonly B[]): (query: string) => TitleMatches<B> {
  // A space before the first word too, so " farm" finds a word that starts "farm" anywhere.
  const rows = [...bills].sort(byNewest).map((bill) => ({ bill, title: ` ${words(bill.title || '')}` }));
  return (query) => {
    const typed = words(query);
    if (!longEnough(typed)) return nothing();
    const needles = typed.split(' ').map((word) => ` ${word}`);
    const found = rows.filter((row) => needles.every((needle) => row.title.includes(needle)));
    const at = found.findIndex((row) => row.title.startsWith(` ${typed}`));
    if (at > 0) found.unshift(...found.splice(at, 1));
    return { bills: found.map((row) => row.bill), closest: at >= 0 };
  };
}

/** The bills whose titles match `query`, in order. To search one list again and again, `prepareTitles`. */
export function searchTitles<B extends TitledBill>(bills: readonly B[], query: string): TitleMatches<B> {
  return searchesTitles(query) ? prepareTitles(bills)(query) : nothing();
}
