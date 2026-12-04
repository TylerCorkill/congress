import { congressFirstYear, uniqBy } from './format';

// Senate session for a date within a Congress (sessions start Jan 3 of each year).
export function sessionOf(congress: number, date?: string) {
  let s = Number(String(date).slice(0, 4)) - congressFirstYear(congress) + 1;
  if (s > 1 && String(date).slice(5, 10) < '01-03') s--;
  // No (or an unreadable) date: the first session, not NaN.
  return Math.min(Math.max(s || 1, 1), 3);
}

// Senate executive-business actions (nominations, treaties) cite roll calls only
// in their text: "Record Vote Number: 274".
export function senateVoteRefs(actions: { text?: string; actionDate?: string }[], congress: number) {
  const refs: { chamber: 'Senate'; congress: number; session: number; roll: number; label?: string; date?: string }[] = [];
  for (const a of uniqBy(actions, (a) => `${a.actionDate}|${a.text}`)) {
    const m = String(a.text).match(/Record Vote (?:Number|No)\.?:?\s*(\d+)/i);
    if (m) refs.push({ chamber: 'Senate', congress, session: sessionOf(congress, a.actionDate), roll: Number(m[1]), label: a.text, date: a.actionDate });
  }
  return uniqBy(refs, (r) => `${r.session}-${r.roll}`).sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.roll - b.roll);
}
