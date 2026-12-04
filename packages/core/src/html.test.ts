import { parse, serialize, type DefaultTreeAdapterMap } from 'parse5';
import { describe, expect, it } from 'vitest';
import { congressFixture } from './testing/fixtures';
import { decodeEntities, htmlBlocks, parseHtml, sanitizedTree, serializeHtml } from './html';

type Node = DefaultTreeAdapterMap['node'];
type Parent = DefaultTreeAdapterMap['parentNode'];

// The oracle: parse5 is a spec-conformant HTML5 parser, so its body is what a browser's
// DOMParser gives. Comments are dropped (serializeHtml leaves them out).
function browser(html: string): string {
  const dropComments = (n: Parent) => {
    n.childNodes = n.childNodes.filter((c: Node) => c.nodeName !== '#comment');
    for (const c of n.childNodes) if ('childNodes' in c) dropComments(c as Parent);
    if ('content' in n && n.content) dropComments(n.content as Parent);
  };
  const doc = parse(html);
  const root = doc.childNodes.find((n) => n.nodeName === 'html') as Parent;
  const body = root.childNodes.find((n) => n.nodeName === 'body') as Parent;
  dropComments(body);
  return serialize(body);
}
const ours = (html: string) => serializeHtml(parseHtml(html));

// Fragments that exercise each rule of the tokenizer and tree construction.
const CASES = [
  '',
  'plain text',
  '  \n leading space',
  '<p>one<p>two',
  '<p>a</p><p>b</p>',
  '</p>stray end',
  'x</p>y',
  '<ul><li>one<li>two</ul>after',
  '<ol><li>a<ul><li>b</ul><li>c</ol>',
  '<li>a<li>b',
  '<div><li>a<p>b<li>c</div>',
  '</li>x<ul><li>y</li></li></ul>',
  '<dl><dt>a<dd>b<dt>c</dl>',
  '<dd>x</dd></dd><dt>y</dt>',
  '<h3>head<h4>sub</h3>after',
  '<h1>a</h2>b',
  '</h3>no heading',
  '<p>para<h3>heading</h3>',
  '<b>bold<p>para</b>rest</p>',
  '<b><p>x</b>y</p>',
  '<p><b>one</p><p>two</b></p>three',
  '<b>1<i>2</b>3</i>4',
  '<a href="x">1<a href="y">2</a>',
  '<b><b><b><b>deep</b></b></b></b>',
  '<b>a</b></b>c',
  '</i>stray',
  '<b><div><i>x</b>y</div>',
  '<b><div><div><div><div><i>x</b>y</div></div></div></div>',
  '<b>1<div>2<i>3<span>4</b>5</span></i></div>',
  '<em>a<p>b<strong>c</em>d</strong>e</p>',
  '<nobr>a<nobr>b</nobr>',
  '<p>br<br>here</br>and<br/>there',
  '</br>',
  '<hr>after<hr/>',
  '<img src=x alt="a &amp; b">',
  '<div class=a id="b" data-x=\'y\' CLASS=dup checked>x</div>',
  '<div  a = "1"  b=2 / >x</div>',
  '<span>open span<div>block</span>x</div>',
  '<span>a</div>b</span>',
  '<pre>\nfirst line\n</pre>',
  '<listing>\nx</listing>',
  '<textarea>\nkeep &amp; <b>raw</b></textarea>',
  '<title>t &amp; t</title>body',
  'text<title>later &amp;</title>',
  '<style>p { color: red }</style><p>x',
  '<script>if (a < b) alert(1)</script>after',
  'x<script>var s = "</scr" + "ipt>";</script>y',
  '<xmp><b>raw</b></xmp>',
  '<plaintext><b>all raw',
  '<!-- comment --><p>x<!-- another -->y',
  '<!-->x',
  '<!--->y',
  '<!-- unclosed',
  '<!DOCTYPE html><p>x',
  '<?xml version="1.0"?><p>x',
  '<![CDATA[x]]>y',
  '</>dropped',
  '</ 3>bogus',
  'a < b and c<',
  'trailing </',
  '<p>unfinished <b',
  '<p a="unterminated',
  '<1>not a tag',
  '<html><head><meta charset=x><link rel=y></head><body><p>x</body></html>',
  '<meta x>  <p>after meta',
  '<base href=x><p>after base',
  '<form><input name=x></form>',
  '<button><p>in button</button>',
  '<p>a&nbsp;b &lt;c&gt; &copy &copyx &amp;amp; &#65; &#x42; &#X43 &#0; &#x110000; &#xD800; &#128; &#150; &unknown; &',
  'caf&eacute; &Scaron;&scaron; &alpha;&Omega;&sigmaf; &frac12; &notin; &noti;',
  '<a title="&amp;b &ampx=1 &amp=2 &amp;">x</a>',
  'line\r\nbreak\rhere',
  'nul\0char',
  '<sub>x</sub><u>y</u><font color=red>z</font><s>w</s>',
  '<center>c</center><section>s</section><aside>a</aside>',
  '<ul><li><p>para in li<li>next</ul>',
  '<address><li>x</address>',
  '<p><li>in p</p>',
  '<b>x</b><b>y</b><b>z</b><b>w</b><p>q',
  '<b class=a><b class=a><b class=a><b class=a><p>noah',
  '<i>1<b>2<u>3<s>4<em>5<p>6</i>7',
  '<a><p>x<a>y',
  '<div><b>open</div>after',
  '<div><b>x</div></b>y',
  '<p><span>a<b>b</span>c</b>d',
];

describe('parseHtml', () => {
  it.each(CASES)('parses %j as a browser does', (html) => {
    expect(ours(html)).toBe(browser(html));
  });

  it('parses real CRS summaries as a browser does', () => {
    const texts = [
      ...congressFixture<{ summaries: { text: string }[] }>('summaries/118@fromDateTime=2023-01-01T00:00:00Z&limit=50&offset=0&sort=updateDate+desc').summaries,
      ...congressFixture<{ summaries: { text: string }[] }>('bill/118/hr/2882/summaries').summaries,
      ...congressFixture<{ summaries: { text: string }[] }>('bill/118/hr/815/summaries').summaries,
    ].map((s) => s.text);
    expect(texts.length).toBeGreaterThan(50);
    for (const t of texts) expect(ours(t)).toBe(browser(t));
  });

  // Known gaps (see html.ts): no table, select or marker handling, and <frameset> is ignored.
  it('parses tables, selects and markers as plain elements', () => {
    expect(ours('<table><tr><td>cell</td></tr></table>')).toBe('<table><tr><td>cell</td></tr></table>');
    expect(ours('<select><option>a<option>b</select>')).toBe('<select><option>a<option>b</option></option></select>');
    expect(ours('<frameset><p>x')).toBe('<p>x</p>');
  });

  it('returns plain nodes', () => {
    expect(parseHtml('<p class="x">a<br>b</p>')).toEqual([
      { type: 'element', tag: 'p', attrs: [['class', 'x']], children: [{ type: 'text', text: 'a' }, { type: 'element', tag: 'br', attrs: [], children: [] }, { type: 'text', text: 'b' }] },
    ]);
  });
});

describe('decodeEntities', () => {
  it('decodes named, numeric and legacy references', () => {
    expect(decodeEntities('no refs')).toBe('no refs');
    expect(decodeEntities('&amp;&lt;&gt;&quot;&apos;&nbsp;')).toBe('&<>"\' ');
    expect(decodeEntities('&#65;&#x42;&#X43;&#68')).toBe('ABCD');
    expect(decodeEntities('&#0;&#xD800;&#x110000;')).toBe('���');
    expect(decodeEntities('&#150;&#x81;')).toBe('–\u0081');
    expect(decodeEntities('&copy &copyx &notit; &bogus; &')).toBe('© ©x ¬it; &bogus; &');
    expect(decodeEntities('&eacute;&Aring;&scaron;&ccaron;&Omega;&sigmaf;&Sigma;')).toBe('éÅščΩςΣ');
  });
  it('keeps a legacy name before = or an alphanumeric in attributes', () => {
    expect(decodeEntities('&amp=1', true)).toBe('&amp=1');
    expect(decodeEntities('&ampx', true)).toBe('&ampx');
    expect(decodeEntities('&amp', true)).toBe('&');
    expect(decodeEntities('&amp x', true)).toBe('& x');
    expect(decodeEntities('&ampx')).toBe('&x');
  });
});

describe('sanitizedTree', () => {
  it('keeps allowed tags without attributes and unwraps the rest', () => {
    const html = '<p class="x" onclick="evil()">Hi <a href="javascript:x">link</a> <script>alert(1)</script><b style="c">bold</b><!-- c --></p><div><h3>H</h3><img src=x onerror=y></div>';
    expect(serializeHtml(sanitizedTree(html))).toBe('<p>Hi link alert(1)<b>bold</b></p><h3>H</h3>');
  });
  it('merges text from unwrapped elements', () => {
    expect(sanitizedTree('a<span>b</span>c')).toEqual([{ type: 'text', text: 'abc' }]);
  });
  it('escapes text and attributes when serializing', () => {
    expect(serializeHtml([{ type: 'text', text: 'a & b < c > d e' }])).toBe('a &amp; b &lt; c &gt; d&nbsp;e');
    expect(serializeHtml([{ type: 'element', tag: 'p', attrs: [['title', 'a & "b" <c>']], children: [] }])).toBe('<p title="a &amp; &quot;b&quot;&nbsp;<c>"></p>');
  });
});

describe('htmlBlocks', () => {
  const blocks = (html: string) => htmlBlocks(sanitizedTree(html));

  it('lays out paragraphs and headings', () => {
    expect(blocks('<h3>Title</h3><p>One <b>bold</b> and <em>it<strong>both</strong></em></p><p>Two</p>')).toEqual([
      { kind: 'h3', runs: [{ text: 'Title', bold: true }], depth: 0 },
      { kind: 'p', runs: [{ text: 'One ' }, { text: 'bold', bold: true }, { text: ' and ' }, { text: 'it', italic: true }, { text: 'both', bold: true, italic: true }], depth: 0, spaced: true },
      { kind: 'p', runs: [{ text: 'Two' }], depth: 0, spaced: true },
    ]);
    expect(blocks('<h4>Sub</h4>loose <i>text</i>')).toEqual([
      { kind: 'h4', runs: [{ text: 'Sub' }], depth: 0 },
      { kind: 'p', runs: [{ text: 'loose ' }, { text: 'text', italic: true }], depth: 0 },
    ]);
  });

  it('lays out nested lists with markers', () => {
    expect(blocks('<p>Intro</p><ul><li>a</li><li>b<ol><li>one</li><li>two</li></ol></li></ul><p>End</p>')).toEqual([
      { kind: 'p', runs: [{ text: 'Intro' }], depth: 0, spaced: true },
      { kind: 'p', runs: [{ text: 'a' }], depth: 1, marker: '•' },
      { kind: 'p', runs: [{ text: 'b' }], depth: 1, marker: '•' },
      { kind: 'p', runs: [{ text: 'one' }], depth: 2, marker: '1.' },
      { kind: 'p', runs: [{ text: 'two' }], depth: 2, marker: '2.', spaced: true },
      { kind: 'p', runs: [{ text: 'End' }], depth: 0, spaced: true },
    ]);
  });

  it('collapses white space and trims around line breaks', () => {
    expect(blocks('<p>  a \n\t b <br>  c   <br><br> </p>')).toEqual([{ kind: 'p', runs: [{ text: 'a b' }, { br: true }, { text: 'c' }], depth: 0, spaced: true }]);
    expect(blocks('<p>x<b> </b><br>y</p>')).toEqual([{ kind: 'p', runs: [{ text: 'x' }, { br: true }, { text: 'y' }], depth: 0, spaced: true }]);
    expect(blocks('<p>x <b> </b><br>y</p>')).toEqual([{ kind: 'p', runs: [{ text: 'x' }, { br: true }, { text: 'y' }], depth: 0, spaced: true }]);
  });

  it('drops empty blocks', () => {
    expect(blocks('<p> </p><p><br></p><ul></ul>')).toEqual([]);
    expect(blocks('')).toEqual([]);
    // A list item outside a list still gets a bullet.
    expect(htmlBlocks([{ type: 'element', tag: 'li', attrs: [], children: [{ type: 'text', text: 'x' }] }])).toEqual([
      { kind: 'p', runs: [{ text: 'x' }], depth: 0, marker: '•' },
    ]);
  });
});
