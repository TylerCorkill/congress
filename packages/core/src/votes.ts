import type { HouseVoteMembers } from '@congress/api/generated';
import { citationHref } from './citations';
import { partyKey, type PartyKey } from './format';
import { legHref } from './routes';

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
  /** House vote type ("Yea-and-Nay") when the question isn't known yet. */
  kind?: string;
  result: string;
  yes?: number;
  no?: number;
};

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
};
type HousePartyTotal = { yeaTotal?: number; nayTotal?: number; presentTotal?: number; notVotingTotal?: number; voteParty?: string; party?: { name?: string; type?: string } };

// A House roll call from the list, filled in with its detail record when loaded.
export function houseVoteRow(v: HouseVoteLike, detail?: (HouseVoteLike & { voteQuestion?: string; votePartyTotal?: HousePartyTotal[] }) | null): VoteRow {
  const d = detail || undefined;
  const totals = d?.votePartyTotal;
  const sum = (rows: HousePartyTotal[], k: 'yeaTotal' | 'nayTotal') => rows.reduce((n, p) => n + (p[k] || 0), 0);
  const type = v.legislationType || '';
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
    kind: v.voteType,
    result: d?.result || v.result || '',
    yes: totals?.length ? sum(totals, 'yeaTotal') : undefined,
    no: totals?.length ? sum(totals, 'nayTotal') : undefined,
  };
}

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
