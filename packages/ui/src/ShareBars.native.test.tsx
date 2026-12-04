import { afterEach, describe, expect, test } from '@jest/globals';
import { Dimensions, Text } from 'react-native';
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
    await render(<ShareBars rows={rows} color="var(--c-R)" style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('Health: 54%')).toBeTruthy();
    expect(screen.getByLabelText('Defense: 1 of 5')).toBeTruthy();
    expect(screen.getByText('54%')).toBeTruthy();
    const json = JSON.stringify(screen.toJSON());
    expect(json).toContain(colors.light.cR);
    expect(json).toContain('"width":"54%"');
    expect(json).toContain('"left":"50%"');
  });

  test('wide: label, bar and number in a row; scale rescales widths', async () => {
    setWindow(900);
    await render(<ShareBars rows={[{ key: 'a', label: 'Health', value: 0.25 }]} color="#00ff00" scale={0.5} />);
    expect(screen.getByLabelText('Health: 25%')).toBeTruthy();
    const json = JSON.stringify(screen.toJSON());
    expect(json).toContain('"width":"50%"');
    expect(json).not.toContain('"left":"');
  });

  test('re-exports sharePct', () => {
    expect(sharePct(0.456)).toBe('46%');
  });
});
