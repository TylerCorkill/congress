// Collects and checks the bill actions in src/sentences.examples.ts (CR-90). Run by hand, not in CI,
// from packages/core. Needs Node 22.18+ (it imports the TypeScript data file).
//
//   node scripts/sentence-examples.mjs collect 119/hr/1 118/s/4072   print those bills' actions (JSON)
//   node scripts/sentence-examples.mjs check                         every example's text, code and date
//                                                                    against the API's
//   node scripts/sentence-examples.mjs blind                         the examples without their answers,
//                                                                    for a second writer (JSON)
//   node scripts/sentence-examples.mjs compare answers.json          that file, with answers filled in,
//                                                                    against the committed sentences
//
// The API needs a key in CONGRESS_API_KEY. With --bulk, collect and check read the Library of
// Congress's public bulk files on govinfo.gov instead, which need none (108th Congress onward).
import { readFileSync } from 'node:fs';
import { ACTION_EXAMPLES, HISTORY_EXAMPLES } from '../src/sentences.examples.ts';

const args = process.argv.slice(2);
const bulk = args.includes('--bulk');
const [mode, ...rest] = args.filter((a) => a !== '--bulk');

let last = 0;
/** At most four requests a second. */
async function get(url, headers = {}) {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, last + 260 - Date.now())));
  last = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': 'congress-examples-collector', ...headers } });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
    if (e[0] !== '#') return ENTITIES[e] ?? all;
    return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  });

/** A small XML reader for the bulk files: elements and text, no attributes. */
function parseXml(xml) {
  const root = { name: '', kids: [], text: '' };
  const stack = [root];
  for (const [, cdata, close, name, selfClosing, text] of xml.matchAll(
    /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)[^>]*?(\/?)>|([^<]+)/g,
  )) {
    const top = stack.at(-1);
    if (cdata !== undefined) top.text += cdata;
    else if (text !== undefined) top.text += unescapeXml(text);
    else if (close) stack.pop();
    else if (name) {
      const node = { name, kids: [], text: '' };
      top.kids.push(node);
      if (!selfClosing) stack.push(node);
    }
  }
  return root;
}

const child = (node, name) => node?.kids.find((k) => k.name === name);
const value = (node, name) => child(node, name)?.text.trim() || undefined;

/** A bill's actions, newest first, as { date, code, source, text }. */
async function actionsOf(key) {
  const [congress, type, number] = key.split('/');
  if (bulk) {
    const url = `https://www.govinfo.gov/bulkdata/BILLSTATUS/${congress}/${type}/BILLSTATUS-${congress}${type}${number}.xml`;
    const xml = parseXml(await (await get(url)).text());
    const bill = child(child(xml, 'billStatus'), 'bill');
    if (!bill) throw new Error(`no bill in ${url}`);
    return (child(bill, 'actions')?.kids ?? [])
      .filter((k) => k.name === 'item')
      .map((item) => ({
        date: value(item, 'actionDate'),
        code: value(item, 'actionCode'),
        source: value(child(item, 'sourceSystem'), 'name'),
        text: value(item, 'text') ?? '',
      }));
  }
  const apiKey = process.env.CONGRESS_API_KEY;
  if (!apiKey) throw new Error('Set CONGRESS_API_KEY, or pass --bulk.');
  const actions = [];
  for (let offset = 0, more = true; more; offset += 250) {
    const url = `https://api.congress.gov/v3/bill/${congress}/${type}/${number}/actions?format=json&limit=250&offset=${offset}`;
    const body = await (await get(url, { 'X-Api-Key': apiKey })).json();
    for (const a of body.actions) {
      actions.push({ date: a.actionDate, code: a.actionCode, source: a.sourceSystem?.name, text: a.text ?? '' });
    }
    more = Boolean(body.pagination?.next);
  }
  return actions;
}

const keyOf = (e) => `${e.congress}/${e.type}/${e.number}`;
const same = (a, b) => a.date === b.date && a.code === b.code && a.text.trim() === b.text.trim();
const spaces = (s) => s.replaceAll('\u00a0', ' ');

async function check() {
  const wanted = new Map();
  for (const e of ACTION_EXAMPLES) wanted.set(keyOf(e), [...(wanted.get(keyOf(e)) ?? []), e]);
  for (const h of HISTORY_EXAMPLES) wanted.set(keyOf(h), [...(wanted.get(keyOf(h)) ?? []), ...h.actions]);
  let checked = 0;
  const missing = [];
  for (const [key, examples] of wanted) {
    const actions = await actionsOf(key);
    for (const e of examples) {
      checked += 1;
      if (!actions.some((a) => same(a, e))) missing.push(`${key} ${e.date} ${e.code ?? '-'} ${e.text}`);
    }
  }
  // A history must also be whole: the source may not have actions that the file doesn't.
  for (const h of HISTORY_EXAMPLES) {
    const actions = await actionsOf(keyOf(h));
    if (actions.length !== h.actions.length) {
      missing.push(`${keyOf(h)} has ${actions.length} actions, the file ${h.actions.length}`);
    }
  }
  for (const line of missing) console.log(line);
  console.log(`${checked} actions of ${wanted.size} bills checked against ${bulk ? 'the bulk files' : 'the API'}: ${missing.length} differ`);
  if (missing.length) process.exitCode = 1;
}

function blind() {
  const actions = ACTION_EXAMPLES.map((e, id) => {
    const { congress, type, number, currentCongress, today, date, code, text } = e;
    return { id, congress, type, number, currentCongress, today, date, code, text, sentence: '', dated: '', row: '' };
  });
  const histories = HISTORY_EXAMPLES.map((h, id) => ({ id, ...h, sentence: '', row: '', stage: '' }));
  console.log(JSON.stringify({ actions, histories }, null, 1));
}

/** The second writer's file: what blind() printed, filled in. `row` may be '' when it is `sentence`. */
function compare(path) {
  const answers = JSON.parse(readFileSync(path, 'utf8'));
  const differences = [];
  const differ = (where, field, mine, theirs, text) => {
    if (spaces(mine) !== spaces(theirs ?? '')) differences.push({ where, text, field, file: mine, second: theirs });
  };
  ACTION_EXAMPLES.forEach((e, id) => {
    const a = answers.actions.find((x) => x.id === id);
    const where = `action ${id}, ${keyOf(e)} ${e.date}`;
    differ(where, 'sentence', e.sentence, a?.sentence, e.text);
    differ(where, 'dated', e.dated, a?.dated, e.text);
    differ(where, 'row', e.row ?? e.sentence, a?.row || a?.sentence, e.text);
  });
  HISTORY_EXAMPLES.forEach((h, id) => {
    const a = answers.histories.find((x) => x.id === id);
    for (const field of ['sentence', 'row', 'stage']) differ(`history ${id}, ${keyOf(h)}`, field, h[field], a?.[field]);
  });
  console.log(JSON.stringify(differences, null, 1));
  console.log(`${differences.length} differences`);
  if (differences.length) process.exitCode = 1;
}

if (mode === 'check') await check();
else if (mode === 'blind') blind();
else if (mode === 'compare' && rest.length === 1) compare(rest[0]);
else if (mode === 'collect' && rest.length) {
  for (const key of rest) console.log(JSON.stringify({ bill: key, actions: await actionsOf(key) }, null, 1));
} else {
  console.error('usage: sentence-examples.mjs collect <congress/type/number>... | check | blind | compare <file> [--bulk]');
  process.exitCode = 1;
}
