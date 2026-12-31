import { describe, expect, test } from '@jest/globals';
import { colors, type ColorToken } from './tokens.generated';

// WCAG 2 contrast of the color roles in tokens.css, in both themes.

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

type Pairs = [on: ColorToken[], fg: ColorToken[]];
const pages: ColorToken[] = ['bg', 'surface'];
// Body text and meaning carried by text color, including the old names still in use. The
// party names of PartySplit are on a Frame's `surface`.
const TEXT: Pairs[] = [
  [pages, ['text', 'muted', 'accent', 'dem', 'rep', 'ind', 'yes', 'no', 'gold', 'success', 'warning', 'danger']],
  [['button', 'buttonHover', 'accent'], ['onButton']],
  [['masthead', 'band'], ['onMasthead']],
  [['scale2'], ['text', 'muted', 'accent']],
  // The state map's tiles (its plain tile is muted on bg, above).
  [['scale1', 'scale2', 'scale3'], ['onScaleLow']],
  [['scale4', 'scale5'], ['onScaleHigh']],
  [['border'], ['text']], // avatar initials
];
// Control outlines and chart marks.
const SHAPES: Pairs[] = [[pages, ['borderStrong', 'mark', 'text', 'cD', 'cR', 'cI', 'cPass', 'cFail', 'cOther', 'cHouse']]];

const cases = (pairs: Pairs[]) => pairs.flatMap(([on, fg]) => fg.flatMap((f) => on.map((b) => [f, b] as const)));

describe.each(['light', 'dark'] as const)('%s theme contrast', (scheme) => {
  const p = colors[scheme];

  test.each(cases(TEXT))('%s text on %s is at least 4.5:1', (fg, bg) => {
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
  });

  test.each(cases(SHAPES))('%s on %s is at least 3:1', (fg, bg) => {
    expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(3);
  });
});
