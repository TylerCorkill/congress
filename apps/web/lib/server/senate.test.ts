import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HttpError } from './errors';
import { normalizeVote, senateVote, senateVoteList, xmlText } from './senate';
import { serverTest, stubFetch } from './testkit';

serverTest();

const fixture = (name: string) => readFileSync(path.join(__dirname, 'testdata', name), 'utf8');

describe('xmlText', () => {
  test.each([
    ['<a>x</a>', 'x'],
    ['<a> x &amp;lt; &lt;&gt;&quot;&apos;&amp; </a>', `x &lt; <>"'&`],
    ['<a id="1">y</a><a>z</a>', 'y'],
    ['<ab>no</ab>', ''],
    ['<a>\n multi\n line </a>', 'multi\n line'],
    ['', ''],
  ])('%j', (xml, want) => expect(xmlText(xml, 'a')).toBe(want));
});

test.each([
  ['Yea', 'Yes'], ['aye', 'Yes'], ['Yes', 'Yes'], ['Guilty', 'Yes'], ['Nay', 'No'], ['No', 'No'], ['Not Guilty', 'No'], ['Present', 'Present'], ['Present, Giving Live Pair', 'Present'], ['Not Voting', 'Not Voting'], ['', 'Not Voting'],
])('normalizeVote(%j)', (v, want) => expect(normalizeVote(v)).toBe(want));

describe('senateVote', () => {
  test('parses a roll call', async () => {
    const calls = stubFetch(() => new Response(fixture('vote_detail.xml')));
    const v = await senateVote(119, 1, 12);
    expect(calls[0].url).toBe('https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00012.xml');
    expect(calls[0].init?.headers).toEqual({ 'User-Agent': 'Mozilla/5.0 (congress-tracker)' });
    expect(v).toEqual({
      chamber: 'Senate',
      congress: 119,
      session: 1,
      roll: 12,
      question: 'On the Nomination (Confirmation: Jane & Co <Doe>)',
      description: 'A "quoted" title',
      result: 'Nomination Confirmed (51-47)',
      date: 'November 20, 2025,  04:15 PM',
      source: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00012.xml',
      document: 'PN1272-5 Extra',
      documentTitle: 'Jane Doe, of Ohio',
      majority: '1/2',
      questionShort: 'On the Nomination',
      resultShort: 'Nomination Confirmed',
      members: [
        { lisId: 'S001', name: 'Al Alpha', lastName: 'Alpha', party: 'R', state: 'AL', vote: 'Yes' },
        { lisId: 'S002', name: 'Bea Beta', lastName: 'Beta', party: 'D', state: 'CA', vote: 'No' },
        { lisId: 'S003', name: 'Gamma', lastName: 'Gamma', party: 'I', state: 'VT', vote: 'Present' },
        { lisId: 'S004', name: 'Dee Delta', lastName: 'Delta', party: 'D', state: 'NY', vote: 'Not Voting' },
      ],
    });
    expect(Object.keys(v)).toEqual(['chamber', 'congress', 'session', 'roll', 'question', 'description', 'result', 'date', 'source', 'document', 'documentTitle', 'majority', 'questionShort', 'resultShort', 'members']);
  });

  test('an amendment vote; empty tags are left out', async () => {
    stubFetch(
      () =>
        new Response(
          '<roll_call_vote><question>On the Amendment</question><amendment><amendment_number>S.Amdt. 6883</amendment_number>' +
            '<amendment_to_document_number>H.R.  2347</amendment_to_document_number></amendment>',
        ),
    );
    expect(await senateVote(119, 2, 267)).toMatchObject({ questionShort: 'On the Amendment', amendment: 'S.Amdt. 6883', amendmentTo: 'H.R. 2347' });
    stubFetch(() => new Response('<roll_call_vote><question/><vote_result></vote_result><amendment><amendment_number/><amendment_to_document_number/></amendment>'));
    const none = await senateVote(119, 2, 1);
    for (const k of ['questionShort', 'resultShort', 'amendment', 'amendmentTo']) expect(none).not.toHaveProperty(k);
  });

  test('impeachment votes count, and other words are kept as cast', async () => {
    const member = (cast: string) => `<member><last_name>X</last_name><vote_cast>${cast}</vote_cast></member>`;
    stubFetch(() => new Response('<roll_call_vote>' + ['Guilty', 'Not Guilty', 'Harris', 'Not Voting', ''].map(member).join('') + '<member/><member></member>'));
    const { members } = await senateVote(116, 2, 33);
    expect(members.map((m) => [m.vote, m.cast])).toEqual([
      ['Yes', undefined],
      ['No', undefined],
      ['Not Voting', 'Harris'],
      ['Not Voting', undefined],
      ['Not Voting', undefined],
      ['Not Voting', undefined],
    ]);
    expect(members.at(-1)).not.toHaveProperty('lastName');
  });

  test.each([
    ['the page a missing roll call redirects to', '<!DOCTYPE html><html><body>Roll call vote not available</body></html>'],
    ['another Congress\u2019s roll call', '<roll_call_vote><congress>119</congress><session>2</session></roll_call_vote>'],
    ['another session\u2019s roll call', '<roll_call_vote><congress>120</congress><session>2</session></roll_call_vote>'],
  ])('%s is a 404', async (_, body) => {
    stubFetch(() => new Response(body));
    await expect(senateVote(120, 1, 1)).rejects.toMatchObject({ status: 404, message: 'No Senate roll call 1 in session 1 of Congress 120 on www.senate.gov' });
  });

  test('leaves out what the XML lacks', async () => {
    stubFetch(() => new Response('<roll_call_vote><vote_question_text>Q</vote_question_text></roll_call_vote>'));
    expect(await senateVote(119, 1, 1)).toEqual({
      chamber: 'Senate', congress: 119, session: 1, roll: 1, question: 'Q', description: '', result: '', date: '',
      source: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00001.xml', members: [],
    });
  });

  test('an upstream error keeps its status', async () => {
    stubFetch(() => new Response('gone', { status: 404 }));
    await expect(senateVote(119, 1, 9999)).rejects.toEqual(new HttpError(404, 'Could not load roll call (404) from www.senate.gov'));
  });

  test('a network failure', async () => {
    stubFetch(() => {
      throw new TypeError('fetch failed', { cause: new Error('ECONNRESET') });
    });
    await expect(senateVote(119, 1, 1)).rejects.toThrow('fetch failed: ECONNRESET');
  });
});

describe('senateVoteList', () => {
  test('parses a vote menu', async () => {
    const calls = stubFetch(() => new Response(fixture('vote_list.xml')));
    const list = await senateVoteList(119, 1);
    expect(calls[0].url).toBe('https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_1.xml');
    const blank = { date: '', issue: '', question: '', result: '', title: '', yeas: 0, nays: 0 };
    expect(list).toEqual({
      chamber: 'Senate',
      congress: 119,
      session: 1,
      source: 'https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_1.xml',
      votes: [
        // vote 12 keeps its tally in a nested element the regexes read directly.
        { roll: 12, date: '2025-11-20', issue: 'PN1272-5', question: 'On the Nomination Confirmation: Jane Doe', result: 'Confirmed', title: 'Jane Doe, of Ohio', yeas: 51, nays: 47 },
        { roll: 1, date: '2025-01-03', issue: 'H.R. 1', question: 'On Passage', result: 'Passed', title: 'Big bill', yeas: 0, nays: 0 },
        { ...blank, roll: 2 },
        { ...blank, roll: 3 },
      ],
    });
  });

  // As senate.gov answered for vote_menu_120_1.xml on December 31, 2026.
  const menu = (congress: string, session: string) =>
    `<vote_summary><congress>${congress}</congress><session>${session}</session><congress_year>2026</congress_year><votes><vote><vote_number>00340</vote_number><vote_date>20-Dec</vote_date></vote></votes></vote_summary>`;

  test.each([
    ['another Congress', '119', '1'],
    ['another session', '120', '2'],
  ])('a menu that names %s lists nothing', async (_, congress, session) => {
    stubFetch(() => new Response(menu(congress, session)));
    expect((await senateVoteList(120, 1)).votes).toEqual([]);
  });

  test('compares the numbers, not the words', async () => {
    stubFetch(() => new Response(menu('0120', '01')));
    expect((await senateVoteList(120, 1)).votes).toHaveLength(1);
  });

  test('a session with no menu, redirected to an HTML page, lists nothing', async () => {
    stubFetch(() => new Response('<!DOCTYPE html><html><body>File not found</body></html>'));
    expect((await senateVoteList(119, 3)).votes).toEqual([]);
  });

  test('dates, numbers and questions', async () => {
    const vote = (body: string) => `<vote>${body}</vote>`;
    stubFetch(
      () =>
        new Response(
          '<congress_year>2025</congress_year>' +
            vote('<vote_number>00007</vote_number><vote_date>3-Feb</vote_date><question><measure>On   the</measure> Motion</question><yeas>1e999</yeas><nays>x</nays>') +
            vote('<vote_date>3-Bad</vote_date>') +
            vote('<vote_date>nodash</vote_date>') +
            vote('<vote_date>1-constructor</vote_date>'),
        ),
    );
    const { votes } = await senateVoteList(119, 1);
    expect(votes.map((v) => [v.roll, v.date, v.question, v.yeas, v.nays])).toEqual([
      [7, '2025-02-03', 'On the Motion', 0, 0],
      [0, '', '', 0, 0],
      [0, '', '', 0, 0],
      [0, '', '', 0, 0],
    ]);
  });

  test('no year, no dates', async () => {
    stubFetch(() => new Response('<vote><vote_date>3-Feb</vote_date></vote>'));
    expect((await senateVoteList(119, 1)).votes[0].date).toBe('');
  });
});
