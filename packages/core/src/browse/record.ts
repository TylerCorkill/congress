import type * as G from '@congress/api/generated';

// The Congressional Record's page counts by part, read from an issue's sections.

type Issue = NonNullable<G.GetDailyCongressionalRecordIssueApiResponse['issue']>;
export type RecordPages = { senate: number; house: number; ext: number; digest: number };

// "S1234" -> 1234.
export const pageNum = (p: unknown) => Number(String(p || '').replace(/^\D+/, '')) || 0;

export function recordPages(issue: Issue): RecordPages {
  const pages: RecordPages = { senate: 0, house: 0, ext: 0, digest: 0 };
  for (const s of issue?.fullIssue?.sections || []) {
    const name = String(s.name || '');
    const k = /senate/i.test(name) ? 'senate' : /house/i.test(name) ? 'house' : /extension/i.test(name) ? 'ext' : /digest/i.test(name) ? 'digest' : null;
    if (k && s.startPage && s.endPage) pages[k] += Math.max(1, pageNum(s.endPage) - pageNum(s.startPage) + 1);
  }
  return pages;
}
