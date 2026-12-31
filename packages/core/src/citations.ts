import { billHref, amendmentHref, clerkYear, houseVoteHref, senateVoteHref } from './routes';
import { sessionOf } from './senateRefs';

// Citations inside action text become in-app links (#4 cross-linking):
//   "H.R. 1234", "S.J.Res. 5"          -> /bill/{congress}/{type}/{n}
//   "S.Amdt. 2137", "H.Amdt. 12"        -> /amendment/{congress}/{type}/{n}
//   "Roll no. 369"                      -> /house-vote/{congress}/{session}/{roll} (the Clerk's page before the 115th)
//   "Record Vote Number: 314"           -> /vote/senate/{congress}/{session}/{roll}
// The Congress is the record's own; the session comes from the action date.

const BILL_TYPES: [RegExp, string][] = [
  [/^H\.\s?J\.\s?Res\.$/i, 'hjres'],
  [/^S\.\s?J\.\s?Res\.$/i, 'sjres'],
  [/^H\.\s?Con\.\s?Res\.$/i, 'hconres'],
  [/^S\.\s?Con\.\s?Res\.$/i, 'sconres'],
  [/^H\.\s?Res\.$/i, 'hres'],
  [/^S\.\s?Res\.$/i, 'sres'],
  [/^H\.\s?R\.$/i, 'hr'],
  [/^S\.$/, 's'],
  [/^H\.\s?Amdt\.$/i, 'hamdt'],
  [/^S\.\s?Amdt\.$/i, 'samdt'],
];

const PATTERN = new RegExp(
  [
    // Bills and amendments; not after a letter or dot ("U.S. 5"), number not followed by a dash ("S. 5-6" stays text).
    String.raw`(?<![A-Za-z.])(H\.\s?J\.\s?Res\.|S\.\s?J\.\s?Res\.|H\.\s?Con\.\s?Res\.|S\.\s?Con\.\s?Res\.|H\.\s?Res\.|S\.\s?Res\.|H\.\s?R\.|H\.\s?Amdt\.|S\.\s?Amdt\.|S\.)\s?(\d{1,5})(?![\d-])`,
    String.raw`(Roll\s+(?:no\.|Call\s+(?:No\.\s*)?)\s*(\d{1,4}))`,
    String.raw`(Record\s+Vote\s+(?:Number|No)\.?:?\s*(\d{1,4}))`,
  ].join('|'),
  'g',
);

export function citationHref(kind: 'leg' | 'house' | 'senate', a: string, n: string, congress: number, date?: string | null): string | null {
  if (kind === 'leg') {
    const type = BILL_TYPES.find(([re]) => re.test(a.replace(/\s+/g, ' ').trim()))?.[1];
    if (!type) return null;
    return type.endsWith('amdt') ? amendmentHref(congress, type, n) : billHref(congress, type, n);
  }
  if (!date) return null;
  const session = sessionOf(congress, date);
  // The Clerk's online roll calls start in 1990: an earlier one stays text.
  if (kind === 'house' && clerkYear(congress, session) < 1990) return null;
  return kind === 'house' ? houseVoteHref(congress, session, n) : senateVoteHref(congress, session, n);
}

// A run of action text: plain text, or a citation with its in-app link.
export type CitationSegment = { text: string; href?: undefined } | { text: string; href: string };

// Split text into plain runs and citation runs (each with its href). The renderers
// (apps/web/lib/citations.tsx, the native one) turn the citation runs into links.
export function citationSegments(text: string | null | undefined, congress: number, date?: string | null): CitationSegment[] {
  const s = String(text ?? '');
  const out: CitationSegment[] = [];
  let last = 0;
  for (const m of s.matchAll(PATTERN)) {
    const [whole] = m;
    const href = m[1]
      ? citationHref('leg', m[1], m[2], congress, date)
      : m[3]
        ? citationHref('house', '', m[4], congress, date)
        : citationHref('senate', '', m[6], congress, date);
    if (!href) continue;
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    out.push({ text: whole, href });
    last = m.index + whole.length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
