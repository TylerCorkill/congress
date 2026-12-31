import { afterEach, describe, expect, test } from '@jest/globals';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { ShareBars, sharePct } from './ShareBars.native';
import { colors } from './tokens.generated';

const setWindow = (width: number) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale: 1 } });
afterEach(() => setWindow(390));

const rows = [
  { key: 'a', label: 'Health', value: 0.54, mark: 0.5 },
  { key: 'b', label: <Text>Defense</Text>, value: 0.2, text: <Text>1 of 5</Text> },
];

describe('ShareBars', () => {
  test('phone: each row reads as label and number', async () => {
    setWindow(390);
    await render(<ShareBars rows={rows} color="var(--c-R)" lineNote="The line marks half." barLabel="Oregon" style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('Health: 54%')).toBeTruthy();
    expect(screen.getByLabelText('Defense: 1 of 5')).toBeTruthy();
    expect(screen.getByText('54%')).toBeTruthy();
    const json = JSON.stringify(screen.toJSON());
    expect(json).toContain(colors.light.cR);
    expect(json).toContain('"width":"54%"');
    expect(json).toContain('"left":"50%"');
    expect(screen.getByLabelText('The line marks half.')).toBeTruthy();
    expect(screen.getByLabelText('Oregon')).toBeTruthy();
    expect(json).not.toContain('borderRadius');
    expect(json).not.toContain(colors.light.surface2);
  });

  test('wide: label, bar and number in a row; scale rescales widths', async () => {
    setWindow(900);
    await render(<ShareBars rows={[{ key: 'a', label: 'Health', value: 0.25 }]} color="#00ff00" lineNote="The line marks half." scale={0.5} />);
    expect(screen.getByLabelText('Health: 25%')).toBeTruthy();
    const json = JSON.stringify(screen.toJSON());
    expect(json).toContain('"width":"50%"');
    expect(json).not.toContain('"left":"');
    // no marks, so no legend
    expect(screen.queryByText('The line marks half.')).toBeNull();
  });

  test('a hairline between rows, a 2px floor for a tiny share and no bar for 0', async () => {
    await render(
      <ShareBars
        color="#00ff00"
        lineNote="The line marks half."
        rows={[
          { key: 'a', label: 'A', value: 0.001, mark: 0.5 },
          { key: 'b', label: 'B', value: 0 },
        ]}
      />,
    );
    const json = JSON.stringify(screen.toJSON());
    expect(json.split('#00ff00')).toHaveLength(2);
    expect(json).toContain('"minWidth":2');
    expect(StyleSheet.flatten(screen.getByLabelText('A: 0%').props.style).borderTopWidth).toBe(0);
    expect(StyleSheet.flatten(screen.getByLabelText('B: 0%').props.style).borderTopWidth).toBe(1);
  });

  test('large text on a tablet puts the bar under the label', async () => {
    Dimensions.set({ window: { width: 900, height: 800, scale: 2, fontScale: 2 } });
    await render(<ShareBars rows={[{ key: 'a', label: 'Health', value: 0.25 }]} color="#00ff00" lineNote="x" />);
    expect(JSON.stringify(screen.toJSON())).not.toContain('"width":240');
  });

  test('re-exports sharePct', () => {
    expect(sharePct(0.456)).toBe('46%');
  });
});
