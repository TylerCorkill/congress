import { useMemo } from 'react';
import { View } from 'react-native';
import { htmlBlocks, sanitizedTree, type HtmlRun } from '@congress/core/html';
import { Text, type FontFamily } from '@congress/ui/native';

// CRS summary / treaty HTML, rendered natively (no WebView): @congress/core/html parses it
// as a browser would, applies the shared allowlist (@congress/core/sanitize: p, b/strong,
// i/em, ul/ol/li, br, h3/h4, no attributes) exactly as the web's DOMParser walk does, and
// lays it out as blocks, which this draws like the web's `.summary` styles (paragraph and
// list spacing of 0.9em, lists indented 1.4em with bullets or numbers). The allowlist keeps
// no <a>, so there are no links to route, as on the web.
// Same props as the web's <SafeHtml> (apps/web/components/ui.tsx), plus the font family
// (the treaty resolution is set in the serif).
export function SafeHtml({ html, family = 'sans' }: { html: string; family?: FontFamily }) {
  const blocks = useMemo(() => htmlBlocks(sanitizedTree(html)), [html]);
  return (
    <View style={{ maxWidth: 680 }}>
      {blocks.map((b, i) => {
        const token = b.kind === 'h3' ? 'heading' : 'body';
        const space = b.spaced && i < blocks.length - 1 ? 13 : b.kind === 'h3' ? 4 : 0;
        const text = (
          <Text token={token} family={family} weight={b.kind === 'h3' ? 600 : undefined} accessibilityRole={b.kind === 'p' ? undefined : 'header'} selectable style={{ flex: b.marker ? 1 : undefined }}>
            {b.runs.map((r, j) => (
              <Run key={j} r={r} token={token} family={family} />
            ))}
          </Text>
        );
        return (
          <View key={i} style={{ marginBottom: space, paddingLeft: Math.max(0, b.depth - (b.marker ? 1 : 0)) * 21 + (b.depth && !b.marker ? 21 : 0) }}>
            {b.marker ? (
              <View style={{ flexDirection: 'row' }}>
                <Text token={token} family={family} hidden style={{ width: 21, textAlign: 'right', paddingRight: 6 }}>
                  {b.marker}
                </Text>
                {text}
              </View>
            ) : (
              text
            )}
          </View>
        );
      })}
    </View>
  );
}

function Run({ r, token, family }: { r: HtmlRun; token: 'heading' | 'body'; family: FontFamily }) {
  if ('br' in r) return '\n';
  if (!r.bold && !r.italic) return r.text;
  return (
    <Text token={token} family={family} weight={r.bold ? 700 : undefined} style={r.italic ? { fontStyle: 'italic' } : undefined}>
      {r.text}
    </Text>
  );
}
