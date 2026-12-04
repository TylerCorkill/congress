import { ALLOWED_TAGS } from './sanitize';

// A small, dependency-free HTML parser for CRS summary and treaty text (no DOM: core runs
// on React Native too). It follows the HTML5 tokenizer and the "in body" tree-construction
// rules a browser's DOMParser applies to these fragments: implied end tags (</p>, </li>),
// block start tags closing an open <p>, void elements, raw-text elements, the list of
// active formatting elements (a <b> left open across paragraphs is reopened in the next
// one) and the adoption agency algorithm for misnested formatting tags (<b><p>x</b>y</p>).
// Tables are parsed as plain elements (no foster parenting), and only the common named
// character references are known; neither appears in congress.gov's summaries.
//
// sanitizedTree() then applies the shared allowlist (./sanitize) the same way the web's
// DOMParser walk does (apps/web/lib/sanitize.ts): disallowed elements are unwrapped,
// keeping their children; attributes are dropped; comments go. serializeHtml() writes a
// tree as innerHTML would, so the two can be compared on real records; htmlBlocks() lays a
// sanitized tree out as paragraphs, headings and list items for the native renderer.

export type HtmlText = { type: 'text'; text: string };
export type HtmlElement = { type: 'element'; tag: string; attrs: [string, string][]; children: HtmlNode[] };
export type HtmlNode = HtmlText | HtmlElement;

// ---------- character references ----------

// Named references (with ";"); the ones marked legacy also match without it, as in HTML5.
const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', shy: '\u00ad',
  ndash: '\u2013', mdash: '\u2014', lsquo: '\u2018', rsquo: '\u2019', sbquo: '\u201a', ldquo: '\u201c', rdquo: '\u201d', bdquo: '\u201e',
  hellip: '\u2026', bull: '\u2022', middot: '\u00b7', sect: '\u00a7', para: '\u00b6', copy: '\u00a9', reg: '\u00ae', trade: '\u2122',
  deg: '\u00b0', plusmn: '\u00b1', times: '\u00d7', divide: '\u00f7', frac12: '\u00bd', frac14: '\u00bc', frac34: '\u00be',
  laquo: '\u00ab', raquo: '\u00bb', lsaquo: '\u2039', rsaquo: '\u203a', cent: '\u00a2', pound: '\u00a3', euro: '\u20ac', yen: '\u00a5',
  iexcl: '\u00a1', iquest: '\u00bf', acute: '\u00b4', cedil: '\u00b8', uml: '\u00a8', macr: '\u00af', ordf: '\u00aa', ordm: '\u00ba',
  sup1: '\u00b9', sup2: '\u00b2', sup3: '\u00b3', micro: '\u00b5', curren: '\u00a4', brvbar: '\u00a6', not: '\u00ac', dagger: '\u2020',
  Dagger: '\u2021', permil: '\u2030', prime: '\u2032', Prime: '\u2033', larr: '\u2190', rarr: '\u2192', uarr: '\u2191', darr: '\u2193',
  le: '\u2264', ge: '\u2265', ne: '\u2260', minus: '\u2212', infin: '\u221e', szlig: '\u00df', aelig: '\u00e6', AElig: '\u00c6',
  oslash: '\u00f8', Oslash: '\u00d8', aring: '\u00e5', Aring: '\u00c5', eth: '\u00f0', ETH: '\u00d0', thorn: '\u00fe', THORN: '\u00de',
  ccedil: '\u00e7', Ccedil: '\u00c7', ntilde: '\u00f1', Ntilde: '\u00d1', yuml: '\u00ff', zwnj: '\u200c', zwj: '\u200d', lrm: '\u200e', rlm: '\u200f',
};
// Accented vowels: &aacute; &Egrave; &ocirc; &uuml; ...
const ACCENTS: [string, string][] = [['acute', '\u0301'], ['grave', '\u0300'], ['circ', '\u0302'], ['uml', '\u0308'], ['tilde', '\u0303']];
for (const v of 'aeiouyAEIOUY')
  for (const [name, mark] of ACCENTS) {
    const ch = (v + mark).normalize('NFC');
    if (ch.length === 1) NAMED[v + name] = ch;
  }
NAMED.atilde = '\u00e3';
NAMED.Atilde = '\u00c3';
NAMED.otilde = '\u00f5';
NAMED.Otilde = '\u00d5';
// Latin Extended letters named by their mark: &scaron; &cacute; &amacr; &eogon; &zdot; ...
const MARKS: [string, string, string][] = [
  ['caron', '\u030c', 'cdenrstzCDENRSTZ'],
  ['acute', '\u0301', 'cgnlrszCLNRSZ'],
  ['macr', '\u0304', 'aeiouAEIOU'],
  ['breve', '\u0306', 'aguAGU'],
  ['ogon', '\u0328', 'aeiuAEIU'],
  ['dot', '\u0307', 'cegzCEGIZ'],
  ['cedil', '\u0327', 'gklnrstGKLNRST'],
  ['circ', '\u0302', 'cghjswCGHJSWY'],
  ['tilde', '\u0303', 'iuIU'],
  ['ring', '\u030a', 'uU'],
  ['dblac', '\u030b', 'ouOU'],
];
for (const [name, mark, letters] of MARKS)
  for (const v of letters) {
    const ch = (v + mark).normalize('NFC');
    if (ch.length === 1) NAMED[v + name] = ch;
  }
Object.assign(NAMED, {
  oelig: '\u0153', OElig: '\u0152', Yuml: '\u0178', fnof: '\u0192', circ: '\u02c6', tilde: '\u02dc', lstrok: '\u0142', Lstrok: '\u0141', dstrok: '\u0111',
  Dstrok: '\u0110', imath: '\u0131', inodot: '\u0131', Idot: '\u0130', ordf: '\u00aa', ensp: '\u2002', hyphen: '\u2010', dash: '\u2010', horbar: '\u2015',
  oline: '\u203e', frasl: '\u2044', weierp: '\u2118', image: '\u2111', real: '\u211c', alefsym: '\u2135', harr: '\u2194', crarr: '\u21b5', lArr: '\u21d0',
  uArr: '\u21d1', rArr: '\u21d2', dArr: '\u21d3', hArr: '\u21d4', forall: '\u2200', part: '\u2202', exist: '\u2203', empty: '\u2205', nabla: '\u2207',
  isin: '\u2208', notin: '\u2209', ni: '\u220b', prod: '\u220f', sum: '\u2211', lowast: '\u2217', radic: '\u221a', prop: '\u221d', ang: '\u2220',
  and: '\u2227', or: '\u2228', cap: '\u2229', cup: '\u222a', int: '\u222b', there4: '\u2234', sim: '\u223c', cong: '\u2245', asymp: '\u2248',
  equiv: '\u2261', sub: '\u2282', sup: '\u2283', nsub: '\u2284', sube: '\u2286', supe: '\u2287', oplus: '\u2295', otimes: '\u2297', perp: '\u22a5',
  sdot: '\u22c5', lceil: '\u2308', rceil: '\u2309', lfloor: '\u230a', rfloor: '\u230b', lang: '\u27e8', rang: '\u27e9', loz: '\u25ca',
  spades: '\u2660', clubs: '\u2663', hearts: '\u2665', diams: '\u2666', check: '\u2713', cross: '\u2717', star: '\u2606', starf: '\u2605',
  half: '\u00bd', frac13: '\u2153', frac23: '\u2154', frac15: '\u2155', frac18: '\u215b', numero: '\u2116', trade: '\u2122', TRADE: '\u2122',
  COPY: '\u00a9', REG: '\u00ae', AMP: '&', LT: '<', GT: '>', QUOT: '"', NewLine: '\n', Tab: '\t', colon: ':', comma: ',', period: '.',
  excl: '!', quest: '?', num: '#', dollar: '$', percnt: '%', lpar: '(', rpar: ')', ast: '*', plus: '+', sol: '/', bsol: '\\', semi: ';',
  equals: '=', commat: '@', lsqb: '[', rsqb: ']', lowbar: '_', grave: '`', lcub: '{', rcub: '}', verbar: '|', vert: '|', hairsp: '\u200a',
  puncsp: '\u2008', numsp: '\u2007', MediumSpace: '\u205f', NoBreak: '\u2060', ZeroWidthSpace: '\u200b', bullet: '\u2022', nldr: '\u2025',
  quot: '"', lsquor: '\u201a', rsquor: '\u2019', ldquor: '\u201e', rdquor: '\u201d', OpenCurlyQuote: '\u2018', CloseCurlyQuote: '\u2019',
  OpenCurlyDoubleQuote: '\u201c', CloseCurlyDoubleQuote: '\u201d', mldr: '\u2026', centerdot: '\u00b7', pm: '\u00b1', div: '\u00f7',
});
for (const [i, g] of [...'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigmaf sigma tau upsilon phi chi psi omega'.split(' ')].entries()) {
  NAMED[g] = String.fromCharCode(0x3b1 + i);
  if (g !== 'sigmaf') NAMED[g[0].toUpperCase() + g.slice(1)] = String.fromCharCode(0x391 + i);
}
NAMED.thetasym = '\u03d1';
NAMED.upsih = '\u03d2';
NAMED.piv = '\u03d6';
// Latin-1 references that HTML5 also accepts without the semicolon.
const LEGACY = new Set(
  'amp lt gt quot nbsp copy reg shy deg plusmn times divide frac12 frac14 frac34 laquo raquo cent pound yen iexcl iquest acute cedil uml macr ordf ordm sup1 sup2 sup3 micro curren brvbar not sect para middot szlig aelig AElig oslash Oslash aring Aring eth ETH thorn THORN ccedil Ccedil ntilde Ntilde yuml'
    .split(' ')
    .concat(Object.keys(NAMED).filter((k) => /^[a-zA-Z](acute|grave|circ|uml|tilde)$/.test(k))),
);
// Numeric references 0x80–0x9F are read as windows-1252.
const CP1252: Record<number, number> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160,
  0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
  0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

function numericRef(n: number): string {
  if (n === 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return '\ufffd';
  return String.fromCodePoint(CP1252[n] ?? n);
}

/** Decode character references in text (inAttr: a legacy name followed by = or an alphanumeric stays as is). */
export function decodeEntities(s: string, inAttr = false): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#[xX][0-9a-fA-F]+;?|#[0-9]+;?|[a-zA-Z][a-zA-Z0-9]*;?)/g, (whole, body: string, offset: number, all: string) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      const n = parseInt(body.slice(hex ? 2 : 1).replace(';', ''), hex ? 16 : 10);
      return numericRef(n);
    }
    if (body.endsWith(';')) {
      const v = NAMED[body.slice(0, -1)];
      if (v !== undefined) return v;
    }
    // Without a semicolon, the longest legacy name that prefixes it.
    const name = body.replace(/;$/, '');
    for (let len = name.length; len > 1; len--) {
      const k = name.slice(0, len);
      if (!LEGACY.has(k)) continue;
      const next = len < name.length ? name[len] : all[offset + whole.length];
      if (inAttr && next && /[=a-zA-Z0-9]/.test(next)) return whole;
      return NAMED[k] + body.slice(len);
    }
    return whole;
  });
}

// ---------- tokenizer ----------

type Token =
  | { kind: 'text'; text: string }
  | { kind: 'start'; tag: string; attrs: [string, string][]; selfClosing: boolean }
  | { kind: 'end'; tag: string }
  | { kind: 'comment' };

const RAW_TEXT = new Set(['script', 'style', 'xmp', 'iframe', 'noembed', 'noframes']);
const RCDATA = new Set(['textarea', 'title']);
const WS = /[\t\n\f\r ]/;

function tokenize(input: string): Token[] {
  const s = input.replace(/\r\n?/g, '\n');
  const out: Token[] = [];
  let i = 0;
  let text = '';
  const flush = () => {
    if (text) out.push({ kind: 'text', text: decodeEntities(text) });
    text = '';
  };
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) {
      text += s.slice(i);
      break;
    }
    text += s.slice(i, lt);
    i = lt;
    const next = s[i + 1];
    if (s.startsWith('<!--', i)) {
      flush();
      // "<!-->" and "<!--->" close at once; an unclosed comment runs to the end.
      const end = s.startsWith('<!-->', i) ? i + 5 : s.startsWith('<!--->', i) ? i + 6 : (() => {
        const e = s.indexOf('-->', i + 4);
        return e < 0 ? s.length : e + 3;
      })();
      out.push({ kind: 'comment' });
      i = end;
    } else if (next === '!' || next === '?') {
      // Doctype, CDATA, processing instructions: bogus comments up to ">".
      flush();
      const e = s.indexOf('>', i + 2);
      out.push({ kind: 'comment' });
      i = e < 0 ? s.length : e + 1;
    } else if (next === '/') {
      const c = s[i + 2];
      if (c === '>') {
        i += 3; // "</>" is dropped
      } else if (c && /[a-zA-Z]/.test(c)) {
        const e = scanTag(s, i + 2);
        if (!e) break; // EOF inside a tag: dropped
        flush();
        out.push({ kind: 'end', tag: e.name });
        i = e.end;
      } else if (c === undefined) {
        text += '</';
        i = s.length;
      } else {
        flush();
        const e = s.indexOf('>', i + 2);
        out.push({ kind: 'comment' });
        i = e < 0 ? s.length : e + 1;
      }
    } else if (next && /[a-zA-Z]/.test(next)) {
      const t = scanTag(s, i + 1);
      if (!t) break;
      flush();
      out.push({ kind: 'start', tag: t.name, attrs: t.attrs, selfClosing: t.selfClosing });
      i = t.end;
      if (RAW_TEXT.has(t.name) || RCDATA.has(t.name) || t.name === 'plaintext') {
        // Raw text up to the matching end tag (plaintext: to the end).
        const re = new RegExp(`</${t.name}[\\t\\n\\f\\r />]`, 'ig');
        re.lastIndex = i;
        const m = t.name === 'plaintext' ? null : re.exec(s);
        const stop = m ? m.index : s.length;
        const raw = s.slice(i, stop);
        if (raw) out.push({ kind: 'text', text: RCDATA.has(t.name) ? decodeEntities(raw) : raw });
        if (m) {
          const e = scanTag(s, stop + 2);
          out.push({ kind: 'end', tag: t.name });
          i = e ? e.end : s.length;
        } else i = s.length;
      }
    } else {
      text += '<';
      i += 1;
    }
  }
  flush();
  return out;
}

// A tag's name, attributes and end, from just after "<" or "</". null at EOF.
function scanTag(s: string, from: number): { name: string; attrs: [string, string][]; selfClosing: boolean; end: number } | null {
  let i = from;
  let name = '';
  while (i < s.length && !WS.test(s[i]) && s[i] !== '/' && s[i] !== '>') name += s[i++];
  const attrs: [string, string][] = [];
  let selfClosing = false;
  while (i < s.length) {
    const c = s[i];
    if (WS.test(c)) {
      i++;
      continue;
    }
    if (c === '>') return { name: name.toLowerCase(), attrs, selfClosing, end: i + 1 };
    if (c === '/') {
      selfClosing = s[i + 1] === '>';
      i++;
      continue;
    }
    // An attribute name (a leading "=" belongs to it).
    let an = s[i++];
    while (i < s.length && !WS.test(s[i]) && s[i] !== '/' && s[i] !== '>' && s[i] !== '=') an += s[i++];
    while (i < s.length && WS.test(s[i])) i++;
    let value = '';
    if (s[i] === '=') {
      i++;
      while (i < s.length && WS.test(s[i])) i++;
      const q = s[i];
      if (q === '"' || q === "'") {
        const e = s.indexOf(q, i + 1);
        if (e < 0) return null;
        value = s.slice(i + 1, e);
        i = e + 1;
      } else {
        while (i < s.length && !WS.test(s[i]) && s[i] !== '>') value += s[i++];
      }
    }
    const key = an.toLowerCase();
    if (!attrs.some(([k]) => k === key)) attrs.push([key, decodeEntities(value, true)]);
    selfClosing = false;
  }
  return null;
}

// ---------- tree construction ----------

const VOID = new Set(['area', 'base', 'basefont', 'bgsound', 'br', 'col', 'embed', 'hr', 'img', 'input', 'keygen', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const HEAD_ONLY = new Set(['base', 'basefont', 'bgsound', 'link', 'meta', 'style', 'script', 'title', 'template', 'noframes']);
const FORMATTING = new Set(['a', 'b', 'big', 'code', 'em', 'font', 'i', 'nobr', 's', 'small', 'strike', 'strong', 'tt', 'u']);
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
// Start tags that close an open <p> (a DOMParser document is in quirks mode, so not <table>).
const CLOSES_P = new Set([
  'address', 'article', 'aside', 'blockquote', 'center', 'details', 'dialog', 'dir', 'div', 'dl', 'fieldset', 'figcaption', 'figure', 'footer',
  'header', 'hgroup', 'main', 'menu', 'nav', 'ol', 'p', 'search', 'section', 'summary', 'ul', 'pre', 'listing', 'form', 'hr', 'xmp', 'plaintext',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'dd', 'dt',
]);
// End tags closed like </div>: pop to the element when it's in scope.
const BLOCK_END = new Set([
  'address', 'article', 'aside', 'blockquote', 'button', 'center', 'details', 'dialog', 'dir', 'div', 'dl', 'fieldset', 'figcaption', 'figure',
  'footer', 'header', 'hgroup', 'listing', 'main', 'menu', 'nav', 'ol', 'pre', 'search', 'section', 'summary', 'ul', 'form',
]);
const SPECIAL = new Set([
  'address', 'applet', 'area', 'article', 'aside', 'base', 'basefont', 'bgsound', 'blockquote', 'body', 'br', 'button', 'caption', 'center', 'col',
  'colgroup', 'dd', 'details', 'dir', 'div', 'dl', 'dt', 'embed', 'fieldset', 'figcaption', 'figure', 'footer', 'form', 'frame', 'frameset', 'h1',
  'h2', 'h3', 'h4', 'h5', 'h6', 'head', 'header', 'hgroup', 'hr', 'html', 'iframe', 'img', 'input', 'keygen', 'li', 'link', 'listing', 'main',
  'marquee', 'menu', 'meta', 'nav', 'noembed', 'noframes', 'object', 'ol', 'p', 'param', 'plaintext', 'pre', 'script', 'search', 'section',
  'select', 'source', 'style', 'summary', 'table', 'tbody', 'td', 'template', 'textarea', 'tfoot', 'th', 'thead', 'title', 'tr', 'track', 'ul', 'wbr', 'xmp',
]);
const SCOPE = new Set(['applet', 'caption', 'html', 'table', 'td', 'th', 'marquee', 'object', 'template', 'body']);
const IMPLIED_END = new Set(['dd', 'dt', 'li', 'optgroup', 'option', 'p', 'rb', 'rp', 'rt', 'rtc']);

type El = HtmlElement & { parent: El | null };
const el = (tag: string, attrs: [string, string][] = []): El => ({ type: 'element', tag, attrs, children: [], parent: null });

/** Parse an HTML fragment as a browser parses it into <body>: the body's children. */
export function parseHtml(html: string): HtmlNode[] {
  const body = el('body');
  const stack: El[] = [body];
  const afe: El[] = []; // active formatting elements (no markers: no tables or applets here)
  let inHead = true; // before the first body content, head-only elements and blank text go to <head>
  let dropNewline = false; // a newline right after <pre>/<listing>/<textarea> is dropped
  const cur = () => stack[stack.length - 1];
  const append = (parent: El, node: El | HtmlText) => {
    const last = parent.children[parent.children.length - 1];
    if (node.type === 'text') {
      if (last?.type === 'text') last.text += node.text;
      else parent.children.push(node);
      return;
    }
    node.parent = parent;
    parent.children.push(node);
  };
  const detach = (node: El) => {
    const p = node.parent;
    if (p) p.children.splice(p.children.indexOf(node), 1);
    node.parent = null;
  };
  const insert = (tag: string, attrs: [string, string][] = []) => {
    const e = el(tag, attrs);
    append(cur(), e);
    stack.push(e);
    return e;
  };
  const inScope = (test: (t: string) => boolean, extra: string[] = []) => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const t = stack[i].tag;
      if (test(t)) return true;
      if (SCOPE.has(t) || extra.includes(t)) return false;
    }
    return false;
  };
  const popUntil = (test: (t: string) => boolean) => {
    while (stack.length > 1) {
      const e = stack.pop()!;
      if (test(e.tag)) return;
    }
  };
  const impliedEnd = (except?: string) => {
    while (stack.length > 1 && IMPLIED_END.has(cur().tag) && cur().tag !== except) stack.pop();
  };
  const closeP = () => {
    if (inScope((t) => t === 'p', ['button'])) {
      impliedEnd('p');
      popUntil((t) => t === 'p');
    }
  };
  const reconstruct = () => {
    if (!afe.length || stack.includes(afe[afe.length - 1])) return;
    let i = afe.length - 1;
    while (i > 0 && !stack.includes(afe[i - 1])) i--;
    for (; i < afe.length; i++) {
      const clone = insert(afe[i].tag, afe[i].attrs);
      afe[i] = clone;
    }
  };
  const sameAttrs = (a: El, b: El) => a.tag === b.tag && JSON.stringify([...a.attrs].sort()) === JSON.stringify([...b.attrs].sort());
  const pushFormatting = (e: El) => {
    const same = afe.filter((x) => sameAttrs(x, e));
    if (same.length >= 3) afe.splice(afe.indexOf(same[0]), 1); // Noah's Ark clause
    afe.push(e);
  };
  const anyOtherEnd = (tag: string) => {
    for (let i = stack.length - 1; i > 0; i--) {
      const node = stack[i];
      if (node.tag === tag) {
        impliedEnd(tag);
        while (stack.length > i) stack.pop();
        return;
      }
      if (SPECIAL.has(node.tag)) return;
    }
  };
  // The adoption agency algorithm (misnested formatting end tags).
  const adoption = (tag: string) => {
    const c = cur();
    if (c.tag === tag && !afe.includes(c)) {
      stack.pop();
      return;
    }
    for (let outer = 0; outer < 8; outer++) {
      let fe: El | undefined;
      for (let i = afe.length - 1; i >= 0; i--)
        if (afe[i].tag === tag) {
          fe = afe[i];
          break;
        }
      if (!fe) return anyOtherEnd(tag);
      const feIdx = stack.indexOf(fe);
      if (feIdx < 0) {
        afe.splice(afe.indexOf(fe), 1);
        return;
      }
      if (!inScope((t) => t === tag) || !stack.slice(feIdx).every((x, k) => k === 0 || !SCOPE.has(x.tag))) return;
      let fbIdx = -1;
      for (let i = feIdx + 1; i < stack.length; i++)
        if (SPECIAL.has(stack[i].tag)) {
          fbIdx = i;
          break;
        }
      if (fbIdx < 0) {
        while (stack.length > feIdx) stack.pop();
        afe.splice(afe.indexOf(fe), 1);
        return;
      }
      const fb = stack[fbIdx];
      const common = stack[feIdx - 1];
      let bookmark: { replace: El } | { after: El } = { replace: fe };
      let node: El = fb;
      let last: El = fb;
      let nodeIdx = fbIdx;
      for (let inner = 1; ; inner++) {
        nodeIdx--;
        node = stack[nodeIdx];
        if (node === fe) break;
        if (inner > 3 && afe.includes(node)) afe.splice(afe.indexOf(node), 1);
        if (!afe.includes(node)) {
          stack.splice(nodeIdx, 1);
          continue;
        }
        const clone = el(node.tag, node.attrs);
        afe[afe.indexOf(node)] = clone;
        stack[nodeIdx] = clone;
        node = clone;
        if (last === fb) bookmark = { after: node };
        detach(last);
        append(node, last);
        last = node;
      }
      detach(last);
      append(common, last);
      const clone = el(fe.tag, fe.attrs);
      for (const ch of fb.children.splice(0)) {
        if (ch.type === 'element') (ch as El).parent = null;
        append(clone, ch as El);
      }
      append(fb, clone);
      if ('replace' in bookmark) afe[afe.indexOf(fe)] = clone;
      else {
        afe.splice(afe.indexOf(fe), 1);
        afe.splice(afe.indexOf(bookmark.after) + 1, 0, clone);
      }
      stack.splice(stack.indexOf(fe), 1);
      stack.splice(stack.indexOf(fb) + 1, 0, clone);
    }
  };

  let headRaw = ''; // the raw text of a <style>/<script>/<title> that went to <head>
  for (const tok of tokenize(html)) {
    if (tok.kind === 'comment') continue;
    if (headRaw) {
      if (tok.kind === 'end' && tok.tag === headRaw) headRaw = '';
      continue;
    }
    if (tok.kind === 'text') {
      let text = tok.text.replace(/\0/g, '');
      if (dropNewline && text.startsWith('\n')) text = text.slice(1);
      dropNewline = false;
      if (inHead) {
        text = text.replace(/^[\t\n\f\r ]+/, '');
        if (!text) continue;
        inHead = false;
      }
      if (!text) continue;
      reconstruct();
      append(cur(), { type: 'text', text });
      continue;
    }
    dropNewline = false;
    const tag = tok.tag;
    if (tok.kind === 'start') {
      if (tag === 'html' || tag === 'body' || tag === 'head' || tag === 'frameset') continue;
      if (inHead && HEAD_ONLY.has(tag)) {
        // Into <head>: not part of the body, and neither is its text.
        if (RAW_TEXT.has(tag) || RCDATA.has(tag)) headRaw = tag;
        continue;
      }
      inHead = false;
      if (tag === 'li' || tag === 'dd' || tag === 'dt') {
        const names = tag === 'li' ? ['li'] : ['dd', 'dt'];
        for (let i = stack.length - 1; i > 0; i--) {
          const t = stack[i].tag;
          if (names.includes(t)) {
            impliedEnd(t);
            popUntil((x) => x === t);
            break;
          }
          if (SPECIAL.has(t) && !['address', 'div', 'p'].includes(t)) break;
        }
        closeP();
        insert(tag, tok.attrs);
      } else if (CLOSES_P.has(tag)) {
        closeP();
        if (HEADINGS.has(tag) && HEADINGS.has(cur().tag)) stack.pop();
        if (VOID.has(tag)) append(cur(), el(tag, tok.attrs));
        else insert(tag, tok.attrs);
        if (tag === 'pre' || tag === 'listing') dropNewline = true;
      } else if (tag === 'a' && afe.some((x) => x.tag === 'a')) {
        const old = afe.filter((x) => x.tag === 'a').pop()!;
        adoption('a');
        if (afe.includes(old)) afe.splice(afe.indexOf(old), 1);
        if (stack.includes(old)) stack.splice(stack.indexOf(old), 1);
        reconstruct();
        pushFormatting(insert(tag, tok.attrs));
      } else if (FORMATTING.has(tag)) {
        reconstruct();
        if (tag === 'nobr' && inScope((t) => t === 'nobr')) {
          adoption('nobr');
          reconstruct();
        }
        pushFormatting(insert(tag, tok.attrs));
      } else if (VOID.has(tag)) {
        reconstruct();
        append(cur(), el(tag, tok.attrs));
      } else {
        if (!HEAD_ONLY.has(tag)) reconstruct();
        insert(tag, tok.attrs);
        if (tag === 'textarea') dropNewline = true;
      }
    } else {
      if (tag === 'body' || tag === 'html' || tag === 'head') continue;
      // Before the body starts, end tags other than </br> are ignored ("</p>x" is just "x").
      if (inHead && tag !== 'br') continue;
      if (tag === 'br') {
        inHead = false;
        reconstruct();
        append(cur(), el('br'));
        continue;
      }
      if (tag === 'p') {
        if (!inScope((t) => t === 'p', ['button'])) {
          inHead = false;
          insert('p');
        }
        impliedEnd('p');
        popUntil((t) => t === 'p');
      } else if (tag === 'li') {
        if (inScope((t) => t === 'li', ['ol', 'ul'])) {
          impliedEnd('li');
          popUntil((t) => t === 'li');
        }
      } else if (tag === 'dd' || tag === 'dt') {
        if (inScope((t) => t === tag)) {
          impliedEnd(tag);
          popUntil((t) => t === tag);
        }
      } else if (HEADINGS.has(tag)) {
        if (inScope((t) => HEADINGS.has(t))) {
          impliedEnd();
          popUntil((t) => HEADINGS.has(t));
        }
      } else if (BLOCK_END.has(tag)) {
        if (inScope((t) => t === tag)) {
          impliedEnd();
          popUntil((t) => t === tag);
        }
      } else if (FORMATTING.has(tag)) adoption(tag);
      else anyOtherEnd(tag);
    }
  }
  return strip(body.children);
}

// Plain nodes, without the parent links.
const strip = (nodes: HtmlNode[]): HtmlNode[] =>
  nodes.map((n) => (n.type === 'text' ? { type: 'text', text: n.text } : { type: 'element', tag: n.tag, attrs: n.attrs, children: strip(n.children) }));

// ---------- the allowlist ----------

/**
 * Apply the shared allowlist (@congress/core/sanitize) to a parsed tree: an allowed element
 * keeps no attribute, any other is replaced by its (sanitized) children.
 */
export function sanitizeTree(nodes: HtmlNode[]): HtmlNode[] {
  const out: HtmlNode[] = [];
  const push = (n: HtmlNode) => {
    const last = out[out.length - 1];
    if (n.type === 'text' && last?.type === 'text') out[out.length - 1] = { type: 'text', text: last.text + n.text };
    else out.push(n);
  };
  for (const n of nodes) {
    if (n.type === 'text') push(n);
    else if (ALLOWED_TAGS.has(n.tag.toUpperCase())) push({ type: 'element', tag: n.tag, attrs: [], children: sanitizeTree(n.children) });
    else sanitizeTree(n.children).forEach(push);
  }
  return out;
}

/** Parse and sanitize: the tree the web's <SafeHtml> would show. */
export const sanitizedTree = (html: string) => sanitizeTree(parseHtml(html));

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/\u00a0/g, '&nbsp;').replace(/"/g, '&quot;');

/** A tree as innerHTML serializes it (comments aside). */
export const serializeHtml = (nodes: HtmlNode[]): string => serialize(nodes, false);

function serialize(nodes: HtmlNode[], raw: boolean): string {
  return nodes
    .map((n) => {
      // innerHTML leaves the text of raw-text elements (<script>, <xmp>, ...) unescaped.
      if (n.type === 'text') return raw ? n.text : escapeText(n.text);
      const attrs = n.attrs.map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join('');
      if (VOID.has(n.tag)) return `<${n.tag}${attrs}>`;
      return `<${n.tag}${attrs}>${serialize(n.children, RAW_TEXT.has(n.tag) || n.tag === 'plaintext')}</${n.tag}>`;
    })
    .join('');
}

// ---------- layout for a native renderer ----------

/** A run of inline text; `br` is a line break. */
export type HtmlRun = { text: string; bold?: boolean; italic?: boolean } | { br: true };
/** A block of a sanitized tree: a paragraph (text outside one is an anonymous paragraph), a heading or a list item's first block. */
export type HtmlBlock = {
  kind: 'p' | 'h3' | 'h4';
  runs: HtmlRun[];
  /** List nesting (0 outside lists). */
  depth: number;
  /** "\u2022" or "3." on a list item's first block. */
  marker?: string;
  /** The last block of a <p> or a list (the web's bottom margin). */
  spaced?: boolean;
};

const BLOCK_TAGS = new Set(['P', 'H3', 'H4', 'UL', 'OL', 'LI']);

/**
 * Lay a sanitized tree out as blocks, collapsing white space as CSS does (runs of spaces
 * and newlines become one space, trimmed at block edges and around line breaks).
 */
export function htmlBlocks(nodes: HtmlNode[]): HtmlBlock[] {
  const blocks: HtmlBlock[] = [];
  let runs: HtmlRun[] = [];
  let pendingMarker: string | undefined;
  let kind: HtmlBlock['kind'] = 'p';
  const lists: { ordered: boolean; n: number }[] = [];
  const flush = (spaced = false) => {
    const clean = collapse(runs);
    runs = [];
    if (clean.length) {
      blocks.push({ kind, runs: clean, depth: lists.length, ...(pendingMarker ? { marker: pendingMarker } : {}) });
      pendingMarker = undefined;
    }
    if (spaced && blocks.length) blocks[blocks.length - 1].spaced = true;
  };
  const walk = (list: HtmlNode[], bold: boolean, italic: boolean) => {
    for (const n of list) {
      if (n.type === 'text') {
        runs.push({ text: n.text, ...(bold ? { bold } : {}), ...(italic ? { italic } : {}) });
        continue;
      }
      const tag = n.tag.toUpperCase();
      if (tag === 'BR') {
        runs.push({ br: true });
        continue;
      }
      if (!BLOCK_TAGS.has(tag)) {
        walk(n.children, bold || tag === 'B' || tag === 'STRONG', italic || tag === 'I' || tag === 'EM');
        continue;
      }
      flush();
      if (tag === 'UL' || tag === 'OL') {
        lists.push({ ordered: tag === 'OL', n: 0 });
        walk(n.children, bold, italic);
        flush();
        lists.pop();
        if (blocks.length) blocks[blocks.length - 1].spaced = !lists.length;
      } else if (tag === 'LI') {
        const l = lists[lists.length - 1];
        if (l) l.n++;
        pendingMarker = l?.ordered ? `${l.n}.` : '\u2022';
        walk(n.children, bold, italic);
        flush();
        pendingMarker = undefined;
      } else {
        const prev = kind;
        kind = tag === 'H3' ? 'h3' : tag === 'H4' ? 'h4' : 'p';
        walk(n.children, bold || tag === 'H3', italic);
        flush(tag === 'P');
        kind = prev;
      }
    }
  };
  walk(nodes, false, false);
  flush();
  return blocks;
}

// Collapse white space across runs; drop empty runs.
function collapse(runs: HtmlRun[]): HtmlRun[] {
  const out: HtmlRun[] = [];
  let space = true; // at a line start: leading white space goes
  for (const r of runs) {
    if ('br' in r) {
      trimEnd(out);
      out.push(r);
      space = true;
      continue;
    }
    let text = r.text.replace(/[\t\n\f\r ]+/g, ' ');
    if (space) text = text.replace(/^ /, '');
    if (!text) continue;
    space = text.endsWith(' ');
    out.push({ ...r, text });
  }
  trimEnd(out);
  while (out.length && 'br' in out[out.length - 1]) out.pop();
  return out.some((r) => !('br' in r)) ? out : [];
}

function trimEnd(out: HtmlRun[]) {
  const last = out[out.length - 1];
  if (last && !('br' in last) && last.text.endsWith(' ')) {
    const text = last.text.slice(0, -1);
    if (text) out[out.length - 1] = { ...last, text };
    else {
      out.pop();
      trimEnd(out);
    }
  }
}
