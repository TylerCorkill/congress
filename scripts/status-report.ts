// Runs the status sentences (packages/core/src/sentences.ts) over real bills and reports how many
// read in plain words, which official wordings are behind the sentences that say how a vote or a
// President went, and where a list row says something its bill page doesn't. It only reads.
//
//   node scripts/status-report.ts                       the proxy's cache (apps/web/.next/cache/congress-api)
//   node scripts/status-report.ts DIR... [--out DIR]    cache folders, or folders of govinfo BILLSTATUS
//                                                       bulk files (the zips, or their XML)
//
// --out writes wordings.md and rows.md there. Needs Node 22.18+.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

// core's sources import each other without extensions, which Node alone doesn't resolve.
registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier.startsWith('.') && !specifier.endsWith('.ts') && context.parentURL?.endsWith('.ts') ? `${specifier}.ts` : specifier, context),
});
const { actionSentence, billStatus, lawsBorneOut, rowStatus } = await import('../packages/core/src/sentences.ts');
const { showsAmendment } = await import('../packages/core/src/wordings.ts');
const { currentCongress } = await import('../packages/core/src/format.ts');

type Action = { text?: string; actionDate?: string };
type Bill = {
  congress: number;
  type: string;
  number: string;
  latestAction?: Action;
  laws?: unknown[];
  introducedDate?: string;
  /** Newest first, when the whole history is there. */
  actions?: Action[];
};

const bills = new Map<string, Bill>();
const keyOf = (b: { congress: number; type: string; number: string }) => `${b.congress}/${b.type}/${b.number}`;
/** Adds what is known about a bill to what already was. */
function add(found: Bill) {
  const b = { ...found, type: found.type.toLowerCase() };
  const before = bills.get(keyOf(b));
  // Cached lists of one bill can be of different ages: the newest latest action stands.
  if ((before?.latestAction?.actionDate ?? '') > (b.latestAction?.actionDate ?? '')) b.latestAction = before!.latestAction;
  bills.set(keyOf(b), { ...before, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) } as Bill);
}

// ---------- the proxy's cache: {t, key, body} files ----------

type Json = Record<string, unknown>;
const isBill = (o: Json) => typeof o.congress === 'number' && typeof o.type === 'string' && /^(h|s)(r|res|conres|jres)?$/i.test(o.type) && o.number !== undefined;

function walk(value: unknown) {
  if (Array.isArray(value)) return value.forEach(walk);
  if (!value || typeof value !== 'object') return;
  const o = value as Json;
  if (isBill(o)) {
    add({ congress: o.congress as number, type: o.type as string, number: String(o.number), latestAction: o.latestAction as Action | undefined, laws: o.laws as unknown[] | undefined, introducedDate: o.introducedDate as string | undefined });
  }
  Object.values(o).forEach(walk);
}

const pages = new Map<string, [number, Action[]][]>();
function readCache(text: string) {
  const { key, body } = JSON.parse(text) as { key?: string; body?: Json };
  const history = key?.match(/bill\/(\d+)\/([a-z]+)\/(\d+)\/actions/i);
  if (!history) return walk(body);
  const id = `${history[1]}/${history[2].toLowerCase()}/${history[3]}`;
  const offset = Number(key!.match(/offset=(\d+)/)?.[1] ?? 0);
  pages.set(id, [...(pages.get(id) ?? []), [offset, (body?.actions ?? []) as Action[]]]);
}

// ---------- govinfo's bulk files ----------

type Node = { name: string; kids: Node[]; text: string };
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
    if (e[0] !== '#') return ENTITIES[e] ?? all;
    return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  });

function parseXml(xml: string): Node {
  const root: Node = { name: '', kids: [], text: '' };
  const stack = [root];
  for (const [, cdata, close, name, selfClosing, text] of xml.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)[^>]*?(\/?)>|([^<]+)/g)) {
    const top = stack.at(-1)!;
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
const child = (node: Node | undefined, name: string) => node?.kids.find((k) => k.name === name);
const value = (node: Node | undefined, name: string) => child(node, name)?.text.trim() || undefined;
const actionOf = (node: Node | undefined): Action => ({ text: value(node, 'text'), actionDate: value(node, 'actionDate') });

function readXml(xml: string) {
  const bill = child(child(parseXml(xml), 'billStatus'), 'bill');
  if (!bill) return;
  const latest = child(bill, 'latestAction');
  add({
    congress: Number(value(bill, 'congress')),
    type: value(bill, 'type') ?? value(bill, 'billType') ?? '',
    number: value(bill, 'number') ?? value(bill, 'billNumber') ?? '',
    introducedDate: value(bill, 'introducedDate'),
    latestAction: latest && actionOf(latest),
    laws: child(bill, 'laws')?.kids,
    actions: (child(bill, 'actions')?.kids ?? []).map(actionOf),
  });
}

/** The files of a zip (deflated or stored), from its central directory. */
function* unzip(zip: Buffer) {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06'));
  let at = zip.readUInt32LE(end + 16);
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    const [method, size, nameLength, extra, comment, local] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
    const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(from, from + size);
    yield (method ? inflateRawSync(data) : data).toString('utf8');
    at += 46 + nameLength + extra + comment;
  }
}

// ---------- read ----------

const args = process.argv.slice(2);
const at = args.indexOf('--out');
const out = at < 0 ? undefined : args.splice(at, 2)[1];
const folders = args.length ? args : [join(import.meta.dirname, '../apps/web/.next/cache/congress-api')];
for (const folder of folders) {
  if (!existsSync(folder)) throw new Error(`No folder ${folder}`);
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    const file = join(folder, name);
    if (name.endsWith('.json')) readCache(readFileSync(file, 'utf8'));
    else if (name.endsWith('.xml')) readXml(readFileSync(file, 'utf8'));
    else if (name.endsWith('.zip')) for (const xml of unzip(readFileSync(file))) readXml(xml);
  }
}
for (const [id, parts] of pages) {
  const [congress, type, number] = id.split('/');
  add({ congress: Number(congress), type, number, actions: parts.sort((a, b) => a[0] - b[0]).flatMap(([, a]) => a) });
}
if (!bills.size) throw new Error('No bills found.');

// ---------- report ----------

const now = new Date();
const current = currentCongress();
const law = 'It became law.';
const count = (n: number) => n.toLocaleString('en-US');
const percent = (n: number, of: number) => (of ? `${((100 * n) / of).toFixed(2)}%` : '-');

type Tally = { latest: number; laws: number; plain: number; official: number; none: number; histories: number };
const tallies = new Map<number, Tally>();
/** sentence -> wording -> the bills that have it, and one of its actions' texts as written. */
const behind = new Map<string, Map<string, { bills: Set<string>; text: string }>>();
type Pair = { row: string; page: string; bills: string[] };
const pairs = new Map<string, Pair>();
const staleLaws = new Map<number, { laws: number; wrong: Map<string, string[]> }>();

// The wordings behind these are listed for someone to read.
const LISTED = new Set(['passed', 'passedWithChanges', 'agreed', 'agreedWithChanges', 'failed', 'proceedRejected', 'dischargeRejected', 'cloture', 'clotureProceed', 'tabled', 'vetoed', 'pocketVetoed', 'overrideFailed', 'signed', 'law']);
const OVER_VETO = /vetoed by|over veto|veto message/i;
// Vote numbers, dates and page numbers differ; the words don't. A bracketed note that only says
// where to look ("(Roll no. N)", "(consideration: CR ...)") is left out.
const WHERE = /\s*\((?:consideration|text|CR|Roll [Nn]o)\b(?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g;
const shape = (text: string) => text.replace(WHERE, '').replace(/\d+/g, 'N').replace(/\s+/g, ' ').trim();
const undated = (text: string) => text.replace(/ on (January|February|March|April|May|June|July|August|September|October|November|December)\s\d{1,2}(?:,\s\d{4})?/g, '').replace(/\u00a0/g, ' ');

function note(sentence: string, text: string, id: string) {
  const wordings = behind.get(sentence) ?? new Map<string, { bills: Set<string>; text: string }>();
  behind.set(sentence, wordings);
  const w = wordings.get(shape(text)) ?? { bills: new Set<string>(), text };
  wordings.set(shape(text), w);
  w.bills.add(id);
}

for (const [id, b] of bills) {
  const t = tallies.get(b.congress) ?? { latest: 0, laws: 0, plain: 0, official: 0, none: 0, histories: 0 };
  tallies.set(b.congress, t);
  const of = { type: b.type, congress: b.congress, currentCongress: current };
  const actions = b.actions ?? [];
  if (b.actions) t.histories++;

  // Every action on its own says what a sentence may be built from, with what the history adds.
  const amended = actions.some((a) => showsAmendment(a.text ?? '', b.type));
  for (const a of [...actions, ...(b.latestAction ? [b.latestAction] : [])]) {
    const s = actionSentence(a, of, { amended });
    if (s?.plain && LISTED.has(s.outcome)) note(s.text.replace(/\u00a0/g, ' '), a.text!.trim(), id);
  }

  // Lists don't give `laws` (openapi/observed.json), so a row is read without them.
  const row = rowStatus({ ...of, introducedDate: b.introducedDate }, b.latestAction);
  if (!b.latestAction?.text?.trim()) t.none++;
  else {
    t.latest++;
    if (lawsBorneOut(b.laws, actions, b.type)?.length) t.laws++;
    else if (row?.plain) t.plain++;
    else t.official++;
  }

  if (!b.actions) continue;
  const page = billStatus({ ...of, laws: b.laws, introducedDate: b.introducedDate }, actions, now);
  const said = page && undated(page.text);
  if (said === "It became law over the President's veto.") {
    for (const a of actions) if (OVER_VETO.test(a.text ?? '')) note(said, a.text!.trim(), id);
  }
  if (said === law && !actions.some((a) => actionSentence(a, of)?.outcome === 'law')) note('It became law.', '(no action says so: the bill has a law number)', id);

  if (lawsBorneOut(b.laws, actions, b.type)?.length) {
    const s = staleLaws.get(b.congress) ?? { laws: 0, wrong: new Map<string, string[]>() };
    staleLaws.set(b.congress, s);
    s.laws++;
    if (row && row.text.replace(/\u00a0/g, ' ') !== law) {
      const what = row.plain ? row.text.replace(/\u00a0/g, ' ') : '(official text)';
      s.wrong.set(what, [...(s.wrong.get(what) ?? []), id]);
    }
  }

  // Official text on a row is the bill's own record; a plain row has to be something the page says.
  if (!row?.plain || !page) continue;
  const claim = row.text.replace(/\u00a0/g, ' ').replace(/ It now goes to the (House|Senate)\./, '');
  const told = said!.replace(/ It now goes to the (House|Senate)\./, '');
  if (page.plain && (told === claim || told.startsWith(`${claim} `) || told.endsWith(` ${claim}`))) continue;
  const general = (s: string) => s.replace(/sent it to the (?!Senate\b|House\b)[^.]*Committee[^.]*\./g, 'sent it to the [committee].');
  const pageWords = page.plain ? general(told) : '(official text)';
  const key = `${general(claim)}\u0000${pageWords}`;
  const pair = pairs.get(key) ?? { row: general(claim), page: pageWords, bills: [] };
  pairs.set(key, pair);
  pair.bills.push(id);
}

const latest = [...tallies].sort((a, b) => b[0] - a[0]);
console.log('Congress | with latest action text | law | plain | official | counted | no text | full histories');
for (const [c, t] of latest) console.log([c, count(t.latest), count(t.laws), count(t.plain), count(t.official), percent(t.laws + t.plain, t.latest), count(t.none), count(t.histories)].join(' | '));

console.log('\nLaws whose row does not say "It became law." (lists give no `laws`)');
for (const [c, s] of [...staleLaws].sort((a, b) => b[0] - a[0])) {
  const n = [...s.wrong.values()].reduce((sum, ids) => sum + ids.length, 0);
  console.log(`${c}: ${count(n)} of ${count(s.laws)} laws`);
}

const sentences = [...behind].sort((a, b) => a[0].localeCompare(b[0]));
console.log(`\n${sentences.length} sentences, ${count(sentences.reduce((n, [, w]) => n + w.size, 0))} wordings behind them; ${pairs.size} ways a row differs from its page`);

if (out) {
  mkdirSync(out, { recursive: true });
  const code = (s: string) => `\`${s.replace(/`/g, "'")}\``;
  const list = [
    '# The official wordings behind each sentence',
    '',
    'Under each sentence the apps show are all the official action texts that produce it. Numbers are written N, and bracketed notes that only point to the Congressional Record or a roll call are left out. A Senate or House pair such as "passed it" and "passed it. It now goes to ..." comes from the bill: the second is said while its Congress still sits, in the chamber where it started. "Over the President\'s veto" is said of a law when any of the actions listed under it is in its history. The count is the number of bills with that wording; the example is one of them, as congress/type/number.',
  ];
  for (const [sentence, wordings] of sentences) {
    list.push('', `## ${sentence}`, '');
    for (const [wording, { bills: ids }] of [...wordings].sort((a, b) => b[1].bills.size - a[1].bills.size)) list.push(`- ${count(ids.size)}, e.g. ${[...ids][0]}: ${code(wording)}`);
  }
  writeFileSync(join(out, 'wordings.md'), `${list.join('\n')}\n`);

  const rows = ['# Where a row differs from its bill page (dates removed)', ''];
  for (const p of [...pairs.values()].sort((a, b) => b.bills.length - a.bills.length)) rows.push(`- ${count(p.bills.length)}, e.g. ${p.bills.slice(0, 3).join(', ')}`, `  - row: ${p.row}`, `  - page: ${p.page}`);
  rows.push('', '# Laws whose row does not say so', '');
  for (const [c, s] of [...staleLaws].sort((a, b) => b[0] - a[0])) {
    rows.push(`## ${c} (${count(s.laws)} laws)`, '');
    for (const [what, ids] of [...s.wrong].sort((a, b) => b[1].length - a[1].length)) rows.push(`- ${count(ids.length)}: ${what} (e.g. ${ids.slice(0, 3).join(', ')})`);
    rows.push('');
  }
  writeFileSync(join(out, 'rows.md'), `${rows.join('\n')}\n`);
}
