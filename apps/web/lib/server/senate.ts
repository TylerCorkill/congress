// Senate roll calls aren't in the congress.gov API; senate.gov publishes them only as XML.
// The few tags we need are parsed with regexes (no XML library) into the shapes of RollCall
// and SenateVoteList (@congress/core/votes; keep them in step).
import type { RollCall, SenateVoteList, VoteMember } from '@congress/core/votes';
import { FETCH_TIMEOUT, causeOf } from './congress';
import { HttpError } from './errors';

export const SENATE_BASE = 'https://www.senate.gov';

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
const decode = (s: string) => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, e: string) => ENTITIES[e]);

const tagRes = new Map<string, RegExp>();

/** The decoded, trimmed text of the first <tag> element in block. */
export function xmlText(block: string, tag: string): string {
  let re = tagRes.get(tag);
  if (!re) tagRes.set(tag, (re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`)));
  const m = re.exec(block);
  return m ? decode(m[1].trim()) : '';
}

/** normalizeVote in @congress/core/votes: Yea/Aye/Guilty -> Yes, Nay/No/Not Guilty -> No. */
export function normalizeVote(v: string): VoteMember['vote'] {
  if (/^(yes|yea|aye|guilty)$/i.test(v)) return 'Yes';
  if (/^(no|nay|not guilty)$/i.test(v)) return 'No';
  if (/present/i.test(v)) return 'Present';
  return 'Not Voting';
}

/** castOf in @congress/core/votes: `cast` keeps a word that is none of the known ones. */
function castOf(word: string): Pick<VoteMember, 'vote' | 'cast'> {
  const vote = normalizeVote(word);
  return vote === 'Not Voting' && word && !/^not voting$/i.test(word) ? { vote, cast: word } : { vote };
}

async function fetchXML(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (congress-tracker)' }, cache: 'no-store', signal: AbortSignal.timeout(FETCH_TIMEOUT) });
  } catch (e) {
    throw new Error(`fetch failed: ${causeOf(e)}`);
  }
  if (!res.ok) throw new HttpError(res.status, `Could not load roll call (${res.status}) from ${new URL(url).host}`);
  return res.text();
}

// senate.gov can answer for a session that hasn't begun with another one's file, so read
// which one the XML says it is. A file that doesn't say is taken at its word.
const another = (xml: string, congress: number, session: number) =>
  ([['congress', congress], ['session', session]] as const).some(([tag, asked]) => {
    const said = xmlText(xml, tag);
    return !!said && Number(said) !== asked;
  });

const squash = (s: string) => s.trim().replace(/\s+/g, ' ');

export async function senateVote(congress: number, session: number, roll: number): Promise<RollCall> {
  const url = `${SENATE_BASE}/legislative/LIS/roll_call_votes/vote${congress}${session}/vote_${congress}_${session}_${String(roll).padStart(5, '0')}.xml`;
  const xml = await fetchXML(url);
  // A roll call that doesn't exist redirects to an HTML page with status 200.
  if (!xml.includes('<roll_call_vote') || another(xml, congress, session)) throw new HttpError(404, `No Senate roll call ${roll} in session ${session} of Congress ${congress} on www.senate.gov`);
  const members = [...xml.matchAll(/<member>([\s\S]*?)<\/member>/g)].map(([, b]) => {
    const lastName = xmlText(b, 'last_name');
    return {
      lisId: xmlText(b, 'lis_member_id'),
      name: `${xmlText(b, 'first_name')} ${lastName}`.trim(),
      ...(lastName ? { lastName } : {}),
      party: xmlText(b, 'party'),
      state: xmlText(b, 'state'),
      ...castOf(xmlText(b, 'vote_cast')),
    };
  });
  // The measure voted on ("H.R. 3684", "PN1272-5"), its title, the majority required ("1/2",
  // "3/5"), the short question and result, and an amendment with what it amends are left out when
  // the XML has none.
  const optional = {
    document: squash(xmlText(xml, 'document_name')),
    documentTitle: xmlText(xml, 'document_title'),
    majority: xmlText(xml, 'majority_requirement'),
    questionShort: squash(xmlText(xml, 'question')),
    resultShort: squash(xmlText(xml, 'vote_result')),
    amendment: squash(xmlText(xml, 'amendment_number')),
    amendmentTo: squash(xmlText(xml, 'amendment_to_document_number')),
  };
  return {
    chamber: 'Senate',
    congress,
    session,
    roll,
    question: xmlText(xml, 'vote_question_text'),
    description: xmlText(xml, 'vote_title'),
    result: xmlText(xml, 'vote_result_text'),
    date: xmlText(xml, 'vote_date'),
    source: url,
    ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v)),
    members,
  } as RollCall;
}

const MONTHS: Record<string, number> = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

/** Number(s) || 0, Infinity included (JSON can't hold it). */
const numberOr0 = (s: string) => {
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};

/**
 * The Senate's per-session vote menu: one entry per roll call with its tally. vote_date is
 * "20-Nov"; the year comes from congress_year. Empty when there is no menu for the session.
 */
export async function senateVoteList(congress: number, session: number): Promise<SenateVoteList> {
  const url = `${SENATE_BASE}/legislative/LIS/roll_call_lists/vote_menu_${congress}_${session}.xml`;
  const xml = await fetchXML(url);
  const year = xmlText(xml, 'congress_year');
  const entries = another(xml, congress, session) ? [] : [...xml.matchAll(/<vote>([\s\S]*?)<\/vote>/g)];
  const votes = entries.map(([, b]) => {
    const [day, mon] = xmlText(b, 'vote_date').split('-');
    const month = mon && Object.hasOwn(MONTHS, mon) ? MONTHS[mon] : 0;
    return {
      roll: numberOr0(xmlText(b, 'vote_number')),
      date: month && year ? `${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}` : '',
      issue: xmlText(b, 'issue'),
      question: xmlText(b, 'question').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
      result: xmlText(b, 'result'),
      title: xmlText(b, 'title'),
      yeas: numberOr0(xmlText(b, 'yeas')),
      nays: numberOr0(xmlText(b, 'nays')),
    };
  });
  return { chamber: 'Senate', congress, session, source: url, votes };
}
