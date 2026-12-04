import { describe, expect, test } from '@jest/globals';
import { decodeEntities, htmlBlocks, parseHtml, sanitizedTree, sanitizeTree, serializeHtml } from './html';

const rt = (html: string) => serializeHtml(parseHtml(html));

describe('decodeEntities', () => {
  test.each([
    ['plain', 'plain'],
    ['a &amp; b', 'a & b'],
    ['&#65;&#x42;&#X43;', 'ABC'],
    ['&#65 x', 'A x'],
    ['&#0;', '�'],
    ['&#x110000;', '�'],
    ['&#xD800;', '�'],
    ['&#x80;', '€'],
    ['&eacute;&Ouml;&scaron;&alpha;&Alpha;', 'éÖšαΑ'],
    ['&amp', '&'],
    ['&ampfoo', '&foo'],
    ['&notit;', '¬it;'],
    ['&unknown;', '&unknown;'],
    ['&x', '&x'],
    ['&mdash;&nbsp;', '— '],
  ])('%s', (input, out) => expect(decodeEntities(input)).toBe(out));

  test('in attributes a legacy name followed by = or alphanumeric stays', () => {
    expect(decodeEntities('&amp=1', true)).toBe('&amp=1');
    expect(decodeEntities('&ampx', true)).toBe('&ampx');
    expect(decodeEntities('&amp;x', true)).toBe('&x');
    expect(decodeEntities('&amp ', true)).toBe('& ');
    expect(decodeEntities('&amp', true)).toBe('&');
    expect(decodeEntities('&ampx', false)).toBe('&x');
  });
});

describe('parseHtml', () => {
  test.each([
    ['text only', 'hello', 'hello'],
    ['paragraphs close implicitly', '<p>a<p>b', '<p>a</p><p>b</p>'],
    ['list items', '<ul><li>a<li>b</ul>', '<ul><li>a</li><li>b</li></ul>'],
    ['dl', '<dl><dt>a<dd>b<dt>c</dl>', '<dl><dt>a</dt><dd>b</dd><dt>c</dt></dl>'],
    ['li closes p', '<p>x<li>y', '<p>x</p><li>y</li>'],
    ['void elements', 'a<br>b<hr>c<img src="x">', 'a<br>b<hr>c<img src="x">'],
    ['self closing', 'a<br/>b', 'a<br>b'],
    ['comments dropped', 'a<!-- x -->b<!-->c<!--->d<!-- open', 'abcd'],
    ['doctype and pi', '<!DOCTYPE html><?xml x?>a<!x', 'a'],
    ['</> dropped', 'a</>b', 'ab'],
    ['bogus end', 'a</ x>b</ x', 'ab'],
    ['lone </ at eof', 'a</', 'a&lt;/'],
    ['lt as text', 'a < b <3', 'a &lt; b &lt;3'],
    ['eof in tag', 'a<b', 'a'],
    ['eof in end tag', 'a</b', 'a'],
    ['eof in quote', 'a<b c="x', 'a'],
    ['attributes', '<a href=x title="a&amp;b" data-x=\'q\' hidden HREF=y =z/>t', '<a href="x" title="a&amp;b" data-x="q" hidden="" =z="">t</a>'],
    ['attr eq spaces', '<a  b = "c" d>t</a>', '<a b="c" d="">t</a>'],
    ['attr slash', '<a b/c>t</a>', '<a b="" c="">t</a>'],
    ['entities in text', '&lt;b&gt; &copy', '&lt;b&gt; ©'],
    ['CRLF', 'a\r\nb\rc', 'a\nb\nc'],
    ['nul chars removed', 'a\0b', 'ab'],
    ['pre drops first newline', '<pre>\nx</pre>', '<pre>x</pre>'],
    ['textarea drops first newline', '<textarea>\n&amp;<b></textarea>', '<textarea>&amp;&lt;b&gt;</textarea>'],
    ['script is raw', '<div><script>if (a<b) x</script>y</div>', '<div><script>if (a&lt;b) x</script>y</div>'],
    ['unclosed raw', '<div><style>a{', '<div><style>a{</style></div>'],
    ['raw end with attrs', '<div><script>x</script  >y', '<div><script>x</script>y</div>'],
    ['raw end tag cut off', '<div><script>x</script a="y', '<div><script>x</script></div>'],
    ['pre with only a newline', '<pre>\n</pre>', '<pre></pre>'],
    ['empty raw', '<div><style></style>y', '<div><style></style>y</div>'],
    ['plaintext', '<div><plaintext><b>x', '<div><plaintext>&lt;b&gt;x</plaintext></div>'],
    ['head-only dropped', '<title>t</title><style>a</style><meta><p>x', '<p>x</p>'],
    ['head raw eof', '<title>t &amp; <b>', ''],
    ['head leading space', '  \n <p>x</p>', '<p>x</p>'],
    ['html/body/head tags ignored', '<html><head></head><body>a</body></html>', 'a'],
    ['head-only after content stays', 'a<meta>b', 'a<meta>b'],
    ['br end', '</br>', '<br>'],
    ['br end after content', 'a</br>b', 'a<br>b'],
    ['p end without open', '</p>', '<p></p>'],
    ['p end in button scope', '<button>a</p>b</button>', '<button>a<p></p>b</button>'],
    ['li end without open', 'a</li>b', 'ab'],
    ['dd end', '<dl><dd>a</dd></dl></dd>', '<dl><dd>a</dd></dl>'],
    ['heading end', '<h3>a</h3><h4>b</h4></h1>', '<h3>a</h3><h4>b</h4>'],
    ['heading closes heading', '<h3>a<h4>b', '<h3>a</h3><h4>b</h4>'],
    ['heading end mismatched', '<h3>a</h4>b', '<h3>a</h3>b'],
    ['div end', '<div><p>a</div>b</div>', '<div><p>a</p></div>b'],
    ['other end tags', '<span>a<i>b</span>c</u>', '<span>a<i>b</i></span><i>c</i>'],
    ['other end blocked by special', '<div><span></div></span>', '<div><span></span></div>'],
    ['li inside div inside li', '<li><div><li>x', '<li><div></div></li><li>x</li>'],
  ])('%s', (_n, html, out) => expect(rt(html)).toBe(out));

  test('text merges across tokens', () => {
    expect(parseHtml('a<!-- -->b')).toEqual([{ type: 'text', text: 'ab' }]);
  });

  test('table-ish and unknown tags parse as plain elements', () => {
    expect(rt('<table><tr><td>a</td></tr></table>')).toBe('<table><tr><td>a</td></tr></table>');
    expect(rt('<foo-bar>x</foo-bar>')).toBe('<foo-bar>x</foo-bar>');
  });

  test('listing/pre closing p', () => {
    expect(rt('<p>a<pre>b')).toBe('<p>a</p><pre>b</pre>');
    expect(rt('<listing>\nb')).toBe('<listing>b</listing>');
  });
});

describe('formatting elements', () => {
  test.each([
    ['reopened in next paragraph', '<p><b>a<p>b', '<p><b>a</b></p><p><b>b</b></p>'],
    ['reconstruct before text', '<b><i>a</b>b', '<b><i>a</i></b><i>b</i>'],
    ['adoption misnest', '<b><p>x</b>y</p>', '<b></b><p><b>x</b>y</p>'],
    ['adoption simple', '<p>1<b>2<i>3</b>4</i>5</p>', '<p>1<b>2<i>3</i></b><i>4</i>5</p>'],
    ['end with no open formatting', '<p>a</b>b', '<p>ab</p>'],
    ['nested anchors', '<a href="1">x<a href="2">y</a>z', '<a href="1">x</a><a href="2">y</a>z'],
    ['nobr nested', '<nobr>a<nobr>b</nobr>c', '<nobr>a</nobr><nobr>b</nobr>c'],
    ['formatting closed simply', '<b>a</b>', '<b>a</b>'],
  ])('%s', (_n, html, out) => expect(rt(html)).toBe(out));

  test('exercise the adoption agency paths without crashing', () => {
    const inputs = [
      '<a href="x"><b><div><i>x</a>y',
      '<a href="1"><div>x<a href="2">y',
      '<b>1<b>2<b>3<b>4<p>5',
      '<b><i><u><s><em><strong><div>x</b>y',
      '<b><table><td></b>x',
      '<p><b>a</p>x</b>y',
      '<a><b><i><u><s><em><strong><div>x</a>y',
      '<b><i><div><em><strong>x</b>y',
      '<b><span><p>x</b>y</span>',
      '<b>1<span>2<p>3</b>4',
      '<b><i><i><i><i><i><p>x</b>',
      '<b><b><b><b><i><i><i><i><div>x</b>y',
      '<b><div><i>x</b>y</i>z',
      '<i><b><p>1</i>2</b>3',
      '<b><div></b>x',
      '<b><div><b>',
      '<b><b><b><b>x</b></b></b></b>',
      '<p><b>a</p></b>',
      '<a href="1">x<a href="2">y<a href="3">z</a></a>',
      '<a href="1"><p>x<a href="2">y</a></p>',
      '<a href="1"><table><td>x<a href="2">y',
    ];
    for (const html of inputs) {
      const out = rt(html);
      expect(out.replace(/<[^>]*>/g, '')).toBe(html.replace(/<[^>]*>/g, ''));
    }
  });
});

describe('sanitizeTree / sanitizedTree', () => {
  test('keeps allowed elements without attributes, unwraps others, merges text', () => {
    const t = sanitizedTree('<p class="x" onclick="y">a<span>b<script>no</script></span>c<b>d</b></p>');
    expect(serializeHtml(t)).toBe('<p>abnoc<b>d</b></p>');
  });

  test('sanitizeTree on handmade nodes', () => {
    expect(sanitizeTree([{ type: 'element', tag: 'x', attrs: [['a', 'b']], children: [{ type: 'text', text: 't' }] }, { type: 'text', text: 'u' }])).toEqual([{ type: 'text', text: 'tu' }]);
  });
});

describe('serializeHtml', () => {
  test('escapes text and attributes, void elements', () => {
    expect(
      serializeHtml([
        { type: 'text', text: 'a & b < c > d e' },
        { type: 'element', tag: 'a', attrs: [['title', 'q"& ']], children: [] },
        { type: 'element', tag: 'br', attrs: [], children: [] },
      ]),
    ).toBe('a &amp; b &lt; c &gt; d&nbsp;e<a title="q&quot;&amp;&nbsp;"></a><br>');
  });
});

describe('htmlBlocks', () => {
  const blocks = (html: string) => htmlBlocks(sanitizedTree(html));

  test('paragraphs, headings, spacing and collapse', () => {
    expect(blocks('<h3>Title</h3><h4>Sub</h4><p>  one\n two <b>bold</b> <i>it</i><br> <br>next </p>')).toEqual([
      { kind: 'h3', runs: [{ text: 'Title', bold: true }], depth: 0 },
      { kind: 'h4', runs: [{ text: 'Sub' }], depth: 0 },
      {
        kind: 'p',
        runs: [{ text: 'one two ' }, { text: 'bold', bold: true }, { text: ' ' }, { text: 'it', italic: true }, { br: true }, { br: true }, { text: 'next' }],
        depth: 0,
        spaced: true,
      },
    ]);
  });

  test('strong and em, loose text, empty blocks', () => {
    expect(blocks('loose <strong>s</strong><em>e</em><p> </p><p></p>')).toEqual([
      { kind: 'p', runs: [{ text: 'loose ' }, { text: 's', bold: true }, { text: 'e', italic: true }], depth: 0, spaced: true },
    ]);
  });

  test('lists: bullets, numbers, nesting, spacing', () => {
    const out = blocks('<ul><li>a<ol><li>x</li><li>y</li></ol></li><li>b</li></ul><p>after</p>');
    expect(out.map((b) => [b.marker, b.depth, b.runs])).toEqual([
      ['•', 1, [{ text: 'a' }]],
      ['1.', 2, [{ text: 'x' }]],
      ['2.', 2, [{ text: 'y' }]],
      ['•', 1, [{ text: 'b' }]],
      [undefined, 0, [{ text: 'after' }]],
    ]);
    expect(out[out.length - 1].spaced).toBe(true);
  });

  test('li outside a list, empty list, only line breaks', () => {
    expect(blocks('<li>x</li>')).toEqual([{ kind: 'p', runs: [{ text: 'x' }], depth: 0, marker: '•' }]);
    expect(blocks('<ul></ul>')).toEqual([]);
    expect(blocks('<p><br></p>')).toEqual([]);
    expect(htmlBlocks([])).toEqual([]);
  });

  test('white space trimming around runs', () => {
    expect(blocks('<p><b> </b>a <b> </b> <i>b</i></p>')[0].runs).toEqual([{ text: 'a ' }, { text: 'b', italic: true }]);
    expect(blocks('<p>a <br> b</p>')[0].runs).toEqual([{ text: 'a' }, { br: true }, { text: 'b' }]);
    expect(blocks('<p>a <b> </b></p>')[0].runs).toEqual([{ text: 'a' }]);
    expect(blocks('<p>a<b> </b></p>')[0].runs).toEqual([{ text: 'a' }]);
    expect(blocks('<p>a<br><br></p>')[0].runs).toEqual([{ text: 'a' }]);
    expect(blocks('<p><br>a</p>')[0].runs).toEqual([{ br: true }, { text: 'a' }]);
  });
});
