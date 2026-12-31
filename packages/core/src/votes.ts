import type { HouseVoteMembers } from '@congress/api/generated';
import { citationHref } from './citations';
import { isBillType, label, legLabel, ordinal, partyKey, type BillType, type PartyKey } from './format';
import { billHref, legHref, treatyHref, voteHref, votesHref } from './routes';

// One roll call in the shape the vote breakdown renders, from either chamber:
// House roll calls come from the generated congress.gov house-vote endpoints
// (see houseRollCall below); Senate ones from app/api/vote/senate (senate.gov XML).

export type VoteCast = 'Yes' | 'No' | 'Present' | 'Not Voting';

export type VoteMember = {
  name: string;
  lastName?: string;
  party: string;
  state: string;
  vote: VoteCast;
  /** The source's own word when it is none of the known ones (a Speaker candidate); vote is then 'Not Voting'. */
  cast?: string;
  bioguideId?: string;
  lisId?: string;
};

export type RollCall = {
  chamber: 'House' | 'Senate';
  congress: number;
  session: number;
  roll: number;
  question: string;
  description: string;
  result: string;
  date: string;
  source: string;
  // Senate only (apps/web/lib/server/senate.ts): the measure ("H.R. 3684"), its title, and
  // the majority required ("1/2", "3/5").
  document?: string;
  documentTitle?: string;
  majority?: string;
  // Senate only: the short question ("On the Nomination") and result ("Nomination Confirmed"),
  // and an amendment vote's amendment ("S.Amdt. 6883") and the measure it amends ("H.R. 2347").
  questionShort?: string;
  resultShort?: string;
  amendment?: string;
  amendmentTo?: string;
  members: VoteMember[];
};

// Every Senate roll call in one session, from senate.gov's vote menu.
export type SenateVoteListItem = {
  roll: number;
  date: string;
  issue: string;
  question: string;
  result: string;
  title: string;
  yeas: number;
  nays: number;
};
export type SenateVoteList = {
  chamber: 'Senate';
  congress: number;
  session: number;
  source: string;
  votes: SenateVoteListItem[];
};

// A House roll call from the generated congress.gov endpoint
// (getHouseVoteMemberVotes), in the shared shape.
export function houseRollCall(v: HouseVoteMembers): RollCall {
  return {
    chamber: 'House',
    congress: v.congress ?? 0,
    session: v.sessionNumber ?? 0,
    roll: v.rollCallNumber ?? 0,
    question: v.voteQuestion || '',
    description: v.voteType || '',
    result: v.result || '',
    date: v.startDate || '',
    source: v.sourceDataURL || '',
    members: (v.results || []).map((r) => ({
      bioguideId: r.bioguideID,
      name: [r.firstName, r.lastName].filter(Boolean).join(' '),
      ...(r.lastName ? { lastName: r.lastName } : {}),
      party: r.voteParty || '',
      state: r.voteState || '',
      ...castOf(r.voteCast),
    })),
  };
}

// The counted vote, plus the source's word when it is none of the known ones (keep in step with
// apps/web/lib/server/senate.ts).
function castOf(word: string | undefined): Pick<VoteMember, 'vote' | 'cast'> {
  const vote = normalizeVote(word);
  return vote === 'Not Voting' && word && !/^not voting$/i.test(word) ? { vote, cast: word } : { vote };
}

// Normalize vote strings across chambers: Yea/Aye -> Yes, Nay/No -> No. In an impeachment trial
// Guilty counts as Yes and Not Guilty as No, as senate.gov counts them.
export function normalizeVote(v: string | undefined): VoteCast {
  if (/^(yes|yea|aye|guilty)$/i.test(v || '')) return 'Yes';
  if (/^(no|nay|not guilty)$/i.test(v || '')) return 'No';
  if (/present/i.test(v || '')) return 'Present';
  return 'Not Voting';
}

// ---------- the Votes list (/votes) ----------

// One row of the combined roll-call list, from either chamber. House rows start from the
// house-vote list (no question or tally) and fill in from each vote's detail; Senate rows
// come whole from the senate.gov vote menu.
export type VoteRow = {
  chamber: 'House' | 'Senate';
  congress: number;
  session: number;
  roll: number;
  /** YYYY-MM-DD (House: the Eastern-time date of startDate). */
  date: string;
  question: string;
  /** The measure as cited: "H.R. 3684", "PN 123-4"; empty when none. */
  issue: string;
  /** House: [type, number] of the measure, for legHref. */
  leg?: [string, string];
  /** Senate: the measure's title from the vote menu. */
  title: string;
  /** House: the amendment voted on ("H.Amdt. 12") and who offered it. */
  amendment?: string;
  amendmentAuthor?: string;
  /** House vote type ("Yea-and-Nay") when the question isn't known yet. */
  kind?: string;
  result: string;
  yes?: number;
  no?: number;
};

const SHORT_DAY = { timeZone: 'UTC', month: 'short', day: 'numeric' } as const;
/** "Dec 11" from YYYY-MM-DD; '' for no date. */
export const shortDay = (ymd: string) => (ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', SHORT_DAY) : '');

export const voteKey = (r: { chamber: string; session: number; roll: number }) => `${r.chamber[0]}${r.session}-${r.roll}`;

// Passed or failed, from the result text of either chamber ("Agreed to", "Cloture Motion
// Rejected", "Not Agreed to", "Nomination Confirmed"). Failure words are checked first.
export function voteOutcome(result: string | undefined): 'passed' | 'failed' | 'other' {
  const r = result || '';
  // "Veto Sustained" means the override failed.
  if (/fail|reject|not agreed|not sustained|veto sustained|defeated|not guilty|not well taken|not invoked/i.test(r)) return 'failed';
  if (/pass|agreed|confirm|adopt|sustain|guilty|well taken|invoked|ratif|overrid/i.test(r)) return 'passed';
  return 'other';
}

export function senateVoteRow(congress: number, session: number, v: SenateVoteListItem): VoteRow {
  return {
    chamber: 'Senate',
    congress,
    session,
    roll: v.roll,
    date: v.date,
    question: v.question,
    issue: v.issue,
    title: v.title,
    result: v.result,
    yes: v.yeas,
    no: v.nays,
  };
}

type HouseVoteLike = {
  congress?: number;
  sessionNumber?: number;
  rollCallNumber?: number;
  startDate?: string;
  result?: string;
  voteType?: string;
  legislationType?: string;
  legislationNumber?: string;
  amendmentType?: string;
  amendmentNumber?: string;
  amendmentAuthor?: string;
};
type HousePartyTotal = { yeaTotal?: number; nayTotal?: number; presentTotal?: number; notVotingTotal?: number; voteParty?: string; party?: { name?: string; type?: string } };

// A House roll call from the list, filled in with its detail record when loaded.
export function houseVoteRow(v: HouseVoteLike, detail?: (HouseVoteLike & { voteQuestion?: string; votePartyTotal?: HousePartyTotal[] }) | null): VoteRow {
  const d = detail || undefined;
  const totals = d?.votePartyTotal;
  const sum = (rows: HousePartyTotal[], k: 'yeaTotal' | 'nayTotal') => rows.reduce((n, p) => n + (p[k] || 0), 0);
  const type = v.legislationType || '';
  const amdtType = d?.amendmentType || v.amendmentType;
  const author = d?.amendmentAuthor || v.amendmentAuthor;
  return {
    chamber: 'House',
    congress: v.congress ?? 0,
    session: v.sessionNumber ?? 0,
    roll: v.rollCallNumber ?? 0,
    date: String(v.startDate || '').slice(0, 10),
    question: d?.voteQuestion || '',
    issue: type ? `${type} ${v.legislationNumber ?? ''}`.trim() : '',
    leg: type ? [type, String(v.legislationNumber ?? '')] : undefined,
    title: '',
    ...(amdtType ? { amendment: legLabel(amdtType, d?.amendmentNumber || v.amendmentNumber) } : {}),
    ...(author ? { amendmentAuthor: author } : {}),
    kind: v.voteType,
    result: d?.result || v.result || '',
    yes: totals?.length ? sum(totals, 'yeaTotal') : undefined,
    no: totals?.length ? sum(totals, 'nayTotal') : undefined,
  };
}

/** A House vote's party totals as PartyTotals, Democrats first. */
export const houseParties = (totals: HousePartyTotal[] | undefined): PartyTotals[] =>
  (totals || [])
    .map((p) => ({
      party: partyKey(p.party?.type || p.voteParty),
      yes: p.yeaTotal || 0,
      no: p.nayTotal || 0,
      present: p.presentTotal || 0,
      nv: p.notVotingTotal || 0,
    }))
    .sort((a, b) => 'DIR'.indexOf(a.party) - 'DIR'.indexOf(b.party));

// Yea share of each party's Yes/No votes, from House party totals (null: no D or R votes).
export function houseShares(totals: HousePartyTotal[] | undefined) {
  const find = (t: string) => (totals || []).find((p) => (p.party?.type || p.voteParty) === t);
  const share = (p?: HousePartyTotal) => {
    const n = (p?.yeaTotal || 0) + (p?.nayTotal || 0);
    return p && n ? (p.yeaTotal || 0) / n : null;
  };
  const D = find('D');
  const R = find('R');
  return { D, R, d: share(D), r: share(R) };
}

// ---------- roll calls a record cites ----------

/** A roll call as a record cites it (bill actions, nominations, treaties). */
export type VoteRef = { chamber: 'House' | 'Senate'; congress: number; session: number; roll: number; label?: string; date?: string; url?: string };

// Yes / No / Present / Not Voting counts by party, and in all.
export function tallyByParty(data: RollCall) {
  const t: Record<PartyKey | 'all', Record<VoteCast, number>> = {
    D: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
    R: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
    I: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
    all: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
  };
  for (const m of data.members) {
    t[partyKey(m.party)][m.vote]++;
    t.all[m.vote]++;
  }
  return t;
}

// ---------- a roll call's page ----------

// The in-app page of a measure a roll call was on: a bill, an amendment or a nomination.
// House rows carry [type, number]; Senate rows only the cited text ("H.R. 3684", "PN12").
export function measureHref(row: Pick<VoteRow, 'congress' | 'issue' | 'leg'>): string | null {
  if (row.leg) return legHref(row.congress, row.leg[0], row.leg[1]);
  const issue = row.issue.trim();
  const pn = issue.match(/^PN\s?(\d+(?:-\d+)?)$/i);
  if (pn) return `/nomination/${row.congress}/${pn[1]}`;
  const m = issue.match(/^(.*?)\s?(\d+)$/);
  return m ? citationHref('leg', m[1], m[2], row.congress) : null;
}

export type PartyTotals = { party: PartyKey; yes: number; no: number; present: number; nv: number };
export const VOTE_LABEL: Record<VoteCast, string> = { Yes: 'Yea', No: 'Nay', Present: 'Present', 'Not Voting': 'Not voting' };

export function partyTotalsOf(members: VoteMember[]): PartyTotals[] {
  const by = new Map<PartyKey, PartyTotals>();
  for (const m of members) {
    const p = partyKey(m.party);
    const t = by.get(p) || { party: p, yes: 0, no: 0, present: 0, nv: 0 };
    if (m.vote === 'Yes') t.yes++;
    else if (m.vote === 'No') t.no++;
    else if (m.vote === 'Present') t.present++;
    else t.nv++;
    by.set(p, t);
  }
  return (['D', 'I', 'R'] as PartyKey[]).filter((p) => by.has(p)).map((p) => by.get(p)!);
}

// The totals tiles: Yea, Nay, (Present), Not voting.
export function totalsTiles(rows: PartyTotals[]) {
  const sum = (k: keyof Omit<PartyTotals, 'party'>) => rows.reduce((n, r) => n + r[k], 0);
  return [
    { n: sum('yes'), label: 'Yea', tone: 'yes' as const },
    { n: sum('no'), label: 'Nay', tone: 'no' as const },
    ...(sum('present') ? [{ n: sum('present'), label: 'Present', tone: 'muted' as const }] : []),
    { n: sum('nv'), label: 'Not voting', tone: 'muted' as const },
  ];
}

// Who voted against most of their own party (Yea/Nay only).
export function crossedSet(members: VoteMember[]) {
  const maj = new Map<PartyKey, VoteCast>();
  for (const p of ['D', 'R', 'I'] as PartyKey[]) {
    const ms = members.filter((m) => partyKey(m.party) === p);
    const y = ms.filter((m) => m.vote === 'Yes').length;
    const n = ms.filter((m) => m.vote === 'No').length;
    if (y !== n) maj.set(p, y > n ? 'Yes' : 'No');
  }
  return new Set(members.filter((m) => (m.vote === 'Yes' || m.vote === 'No') && maj.has(partyKey(m.party)) && maj.get(partyKey(m.party)) !== m.vote));
}

// ---------- a roll call's title and facts ----------

// What the vote pages and the Votes list call a vote, so it has the same title in both.

export type BillRef = { type: BillType; number: number };

/** The bill or resolution a type and number name ("HR" or "H.J.Res.", "3684"); null for anything else. */
export function billRef(type: string | undefined, number: string | number | undefined): BillRef | null {
  const t = String(type ?? '').replace(/[.\s]/g, '').toLowerCase();
  return isBillType(t) && /^\d+$/.test(String(number)) ? { type: t, number: Number(number) } : null;
}

/** billRef of a citation as senate.gov writes it ("H.R. 3684", "S.J.Res. 5"). */
export function citedBill(cite: string): BillRef | null {
  const m = cite.match(/^(.*?)\s*(\d+)$/);
  return m ? billRef(m[1], m[2]) : null;
}

// Question wordings shown sentence-cased; any other keeps the official casing.
const QUESTIONS = [
  'On passage', 'On passage of the bill', 'On the nomination', 'On the cloture motion', 'On the motion to proceed',
  'On the motion to table', 'On the resolution', 'On the joint resolution', 'On the concurrent resolution',
  'On the amendment', 'On agreeing to the resolution', 'On agreeing to the amendment', 'On motion to recommit',
  'On motion to suspend the rules and pass', 'On the motion', 'On the motion to discharge', 'On cloture on the motion to proceed',
  'On overriding the veto', 'On the point of order',
];

/** A vote's question as shown, naming the amendment ("S.Amdt. 6883") when it was on one. */
export function voteQuestionText(question: string, amendment?: string): string {
  const q = QUESTIONS.find((s) => s.toLowerCase() === question.toLowerCase()) ?? question;
  if (!q || !amendment || q.includes(amendment)) return q;
  // "On the amendment S.Amdt. 1", but "On the cloture motion, S.Amdt. 1"
  return `${q}${/(amendment|to table)$/i.test(q) ? '' : ','} ${amendment}`;
}

export type VoteTitleSource = {
  /** The measure voted on, as cited ("PN12-3", "Treaty Doc. 117-3"); '' when none. */
  measure: string;
  /** The bill or resolution voted on or amended, and its title once loaded. */
  bill?: BillRef | null;
  billTitle?: string;
  /** As shown (voteQuestionText). */
  question: string;
  // senate.gov's text: the vote menu's title, the document's title and the vote's description.
  menuTitle?: string;
  documentTitle?: string;
  description?: string;
};

const unprefixed = (s = '') => s.replace(/^(Confirmation|Motion to Invoke Cloture):\s*/i, '');

/**
 * What a vote was about. A bill's title comes only from the bill (senate.gov's text can be out of
 * date), else its citation. A nomination takes the vote menu's title (the list has no other, so the
 * list and the page agree), else its document's; anything else the menu title
 * without a repeat of the number. With no measure, the question.
 */
export function voteTitle({ measure, bill, billTitle, question, menuTitle = '', documentTitle, description }: VoteTitleSource): string {
  if (bill) return billTitle || label(bill.type, bill.number);
  if (!measure) return question;
  if (/^PN/i.test(measure)) return unprefixed(menuTitle) || unprefixed(documentTitle) || unprefixed(description) || question;
  const menu = menuTitle.startsWith(measure) ? menuTitle.slice(measure.length).replace(/^[\s;:,.·-]+/, '') : menuTitle;
  return menu || documentTitle || description || question;
}

// ---------- a row of the Votes list ----------

/** The bill or resolution a list row's vote was on (or amended); null for anything else. */
export const rowBill = (row: Pick<VoteRow, 'issue' | 'leg'>): BillRef | null => (row.leg ? billRef(row.leg[0], row.leg[1]) : citedBill(row.issue));

/** What a row of the Votes list shows; plain values only. */
export type VoteListRow = {
  key: string;
  chamber: 'House' | 'Senate';
  roll: number;
  /** The vote's page. */
  href: string;
  /** "House vote 355" */
  number: string;
  /** "Dec 11"; '' when unknown. */
  date: string;
  title: string;
  /** The procedural question; '' when it is already the title. */
  question: string;
  /** "H.R. 1520", "PN12-3"; '' when the vote had no measure. */
  measureLabel: string;
  measureHref: string | null;
  /** The totals: with yes and no, still to come, or not to be had (totalsNote says why, if known). */
  totals: 'ready' | 'loading' | 'none';
  yes?: number;
  no?: number;
  totalsNote?: string;
  /** The source's own words. */
  result: string;
  /** The whole row is waiting for its vote's detail. */
  pending: boolean;
};

export function voteListRow(row: VoteRow, { billTitle, pending = false, note }: { billTitle?: string; pending?: boolean; note?: string } = {}): VoteListRow {
  // The vote menu ends an amendment vote's question with the amendment's number.
  const cited = row.question.match(/^(.*?)\s*(S\.(?:Up\.)?\s?Amdt\.\s*\d+)$/i);
  const [words, amendment] = cited ? [cited[1], cited[2]] : [row.question, row.amendment];
  // As the vote's page words it.
  const asked = voteQuestionText(words, amendment) || (row.kind ? `${row.kind} vote` : 'Roll-call vote');
  const question = row.amendmentAuthor && /^on agreeing to the amendment/i.test(words) ? `${asked}: ${row.amendmentAuthor}` : asked;
  const measureLabel = row.leg ? legLabel(row.leg[0], row.leg[1]) : row.issue;
  const title = voteTitle({ measure: measureLabel, bill: rowBill(row), billTitle, question: asked, menuTitle: row.title });
  // Quorum calls and Speaker elections have no yes or no.
  const counted = !/quorum|election of the speaker/i.test(row.question) && !!(row.yes || row.no);
  const uncounted = row.yes == null || row.no == null;
  return {
    key: voteKey(row),
    chamber: row.chamber,
    roll: row.roll,
    href: voteHref(row.chamber, row.congress, row.session, row.roll),
    number: `${row.chamber} vote ${row.roll}`,
    date: shortDay(row.date),
    title,
    question: question === title ? '' : question,
    measureLabel,
    measureHref: measureLabel ? measureHref(row) : null,
    ...(counted ? { totals: 'ready' as const, yes: row.yes, no: row.no } : { totals: pending ? ('loading' as const) : ('none' as const) }),
    ...(!counted && !pending && uncounted && note ? { totalsNote: note } : {}),
    result: row.result,
    pending,
  };
}

/** One "At a glance" fact. */
export type VoteFact = { label: string; text: string; href?: string };

const NEEDED: Record<string, string> = { '1/2': 'A simple majority', '3/5': 'Three fifths', '2/3': 'Two thirds', '3/4': 'Three quarters' };

// A cited nomination or treaty as a fact; bills come from `bill`.
function measureFact(congress: number, cite: string): VoteFact | null {
  if (/^PN/i.test(cite)) return { label: 'Nomination', text: cite, href: measureHref({ congress, issue: cite }) ?? undefined };
  const t = cite.match(/^(?:Treaty Doc\.|TDoc)\s*(\d+)-(\d+)([A-Z])?$/i);
  return t ? { label: 'Treaty', text: cite, href: treatyHref(t[1], t[2], t[3]) } : null;
}

export type VoteFactsSource = {
  chamber: 'House' | 'Senate';
  congress: number;
  session: number;
  measure: string;
  bill: BillRef | null;
  amendment?: { label: string; href: string | null; author?: string } | null;
  question: string;
  result: string;
  /** Senate: the majority required ("1/2"). */
  majority?: string;
  /** House: "Yea-and-Nay". */
  voteType?: string;
  /** "December 11, 2026" and "10:53 a.m.", Eastern. */
  date: string;
  time: string;
};

/** The "At a glance" facts, each left out when missing. */
export function voteFacts(v: VoteFactsSource): VoteFact[] {
  const fact = (name: string, text: string | undefined, href?: string | null): VoteFact | null =>
    text ? { label: name, text, ...(href ? { href } : {}) } : null;
  return [
    v.bill ? fact('Bill', label(v.bill.type, v.bill.number), billHref(v.congress, v.bill.type, v.bill.number)) : measureFact(v.congress, v.measure),
    fact('Amendment', v.amendment?.label, v.amendment?.href),
    fact('Offered by', v.amendment?.author),
    fact('Question', v.question),
    fact('Result', v.result),
    fact('Needed', v.majority && (NEEDED[v.majority] ?? v.majority)),
    fact('Vote type', v.voteType),
    fact('Date', v.date),
    fact('Time', v.time),
    fact('Session', `${ordinal(v.congress)} Congress, ${ordinal(v.session)} session`, votesHref({ chamber: v.chamber === 'House' ? 'house' : 'senate', congress: v.congress, session: v.session })),
  ].filter((f): f is VoteFact => !!f);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const clock = (h: number, minute: string, pm: boolean) => `${h}:${minute} ${pm ? 'p.m.' : 'a.m.'}`;
const longDate = (ymd: string) => `${MONTHS[Number(ymd.slice(5, 7)) - 1]} ${Number(ymd.slice(8, 10))}, ${ymd.slice(0, 4)}`;

/** A roll call's day and time in Eastern time: the YYYY-MM-DD, "December 11, 2026" and "10:53 a.m.". */
export type VoteTime = { day: string; date: string; time: string };
const at = (day: string, time: string): VoteTime => ({ day, date: day ? longDate(day) : '', time });

/** A House roll call's startDate, an instant with its offset. */
export function houseVoteTime(startDate: string | undefined): VoteTime {
  const t = new Date(startDate || '');
  if (Number.isNaN(t.getTime())) return at('', '');
  const zone = { timeZone: 'America/New_York' };
  const [h, minute] = t.toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' }).split(':');
  return at(t.toLocaleDateString('en-CA', zone), clock(Number(h) % 12 || 12, minute, Number(h) >= 12));
}

/** A Senate roll call's date, already Eastern ("December 10, 2026,  11:50 AM"). menuDay (YYYY-MM-DD) wins. */
export function senateVoteTime(xmlDate: string | undefined, menuDay?: string): VoteTime {
  const m = String(xmlDate || '').match(/^([A-Za-z]+) (\d{1,2}), (\d{4})(?:,\s*(\d{1,2}):(\d{2})\s*([AP])M)?/);
  const month = m ? MONTHS.indexOf(m[1]) + 1 : 0;
  const day = month ? `${m![3]}-${String(month).padStart(2, '0')}-${m![2].padStart(2, '0')}` : '';
  return at(menuDay || day, m?.[4] ? clock(Number(m[4]), m[5], m[6] === 'P') : '');
}

const collator = new Intl.Collator('en');

/** Members by last name, then state, then full name. */
export const byLastName = (a: VoteMember, b: VoteMember) =>
  collator.compare(a.lastName || a.name, b.lastName || b.name) || collator.compare(a.state, b.state) || collator.compare(a.name, b.name);

// ---------- Senate Bioguide IDs ----------

// A name folded for matching: no accents, case or punctuation.
export const normName = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

// senate.gov's XML names senators by LIS ID only; ids maps "state|lastname" (normName) to
// Bioguide IDs (useSenateBioguide in views/rollCall builds it from the member list).
export function withBioguide(data: RollCall, ids: Map<string, string>): RollCall {
  if (!ids.size) return data;
  return {
    ...data,
    members: data.members.map((m) => {
      if (m.bioguideId) return m;
      // "Catherine Cortez Masto": try everything after the first name, then the last word.
      const words = m.name.split(' ');
      const id = ids.get(`${m.state}|${normName(words.slice(1).join(' ') || m.name)}`) || ids.get(`${m.state}|${normName(words[words.length - 1])}`);
      return id ? { ...m, bioguideId: id } : m;
    }),
  };
}
