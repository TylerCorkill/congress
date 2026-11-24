import 'server-only';
import { HttpError } from './http';
import { normalizeVote, type RollCall, type SenateVoteList } from '@/lib/votes';

// Senate roll calls aren't in the congress.gov API; senate.gov publishes them only
// as XML. Parse the few tags we need with regexes (no XML library) into JSON.

const decodeXml = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const xmlText = (block: string, tag: string) => {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`));
  return m ? decodeXml(m[1].trim()) : '';
};

async function fetchXml(url: string) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (congress-tracker)' }, cache: 'no-store' });
  if (!res.ok) throw new HttpError(res.status, `Could not load roll call (${res.status}) from ${new URL(url).host}`);
  return res.text();
}

export async function senateVote(congress: number, session: number, roll: number): Promise<RollCall> {
  const url = `https://www.senate.gov/legislative/LIS/roll_call_votes/vote${congress}${session}/vote_${congress}_${session}_${String(roll).padStart(5, '0')}.xml`;
  const xml = await fetchXml(url);
  const members = [...xml.matchAll(/<member>([\s\S]*?)<\/member>/g)].map(([, b]) => ({
    lisId: xmlText(b, 'lis_member_id'),
    name: `${xmlText(b, 'first_name')} ${xmlText(b, 'last_name')}`.trim(),
    party: xmlText(b, 'party'),
    state: xmlText(b, 'state'),
    vote: normalizeVote(xmlText(b, 'vote_cast')),
  }));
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
    members,
  };
}

const MONTHS: Record<string, number> = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

// The Senate's per-session vote menu: one entry per roll call with its tally.
// vote_date is "20-Nov"; the year comes from congress_year.
export async function senateVoteList(congress: number, session: number): Promise<SenateVoteList> {
  const url = `https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_${congress}_${session}.xml`;
  const xml = await fetchXml(url);
  const year = xmlText(xml, 'congress_year');
  const votes = [...xml.matchAll(/<vote>([\s\S]*?)<\/vote>/g)].map(([, b]) => {
    const [d, mon] = xmlText(b, 'vote_date').split('-');
    return {
      roll: Number(xmlText(b, 'vote_number')) || 0,
      date: year && MONTHS[mon] ? `${year}-${String(MONTHS[mon]).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '',
      issue: xmlText(b, 'issue'),
      question: xmlText(b, 'question').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
      result: xmlText(b, 'result'),
      title: xmlText(b, 'title'),
      yeas: Number(xmlText(b, 'yeas')) || 0,
      nays: Number(xmlText(b, 'nays')) || 0,
    };
  });
  return { chamber: 'Senate', congress, session, source: url, votes };
}
