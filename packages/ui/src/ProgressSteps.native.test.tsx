import { afterEach, beforeEach, describe, expect, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { ProgressSteps } from './ProgressSteps.native';
import { colors } from './tokens.generated';

const setWindow = (width: number, fontScale = 1) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
type Node = { props: Record<string, unknown> };
const flat = (n: unknown) => StyleSheet.flatten((n as Node).props.style as never) as Record<string, unknown>;
const byRole = (role: string) => screen.container.queryAll((n) => n.props.role === role);
const items = () => byRole('listitem');

const steps = [
  { label: 'Introduced', date: 'Dec 9', done: true },
  { label: 'Committee', done: true },
  { label: 'Passed House', done: false },
  { label: 'Vetoed', date: 'Dec 23', done: false, halted: true },
];

beforeEach(() => setWindow(390));
afterEach(() => setWindow(390));

describe('ProgressSteps', () => {
  test('each step reads as one, in words', async () => {
    await render(<ProgressSteps steps={steps} style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('Progress')).toBeTruthy();
    expect(items().map((i) => i.props.accessibilityLabel)).toEqual([
      'Introduced, done, Dec 9',
      'Committee, done, Date not recorded',
      'Passed House, Not yet',
      'Vetoed, Dec 23',
    ]);
    expect(screen.getByText('Date not recorded')).toBeTruthy();
    expect(screen.getByText('Not yet')).toBeTruthy();
    expect(items().map((i) => flat(i).borderLeftColor)).toEqual([colors.light.text, colors.light.text, colors.light.border, colors.light.text]);
  });

  test.each([
    [390, 1, 'column'],
    [820, 1, 'row'],
    [820, 2, 'column'],
  ])('at %ipt and font scale %i: a %s', async (width, scale, direction) => {
    setWindow(width, scale);
    await render(<ProgressSteps steps={steps} aria-label="Stages" />);
    expect(flat(screen.getByLabelText('Stages')).flexDirection).toBe(direction);
    expect(flat(items()[0])[direction === 'row' ? 'borderTopWidth' : 'borderLeftWidth']).toBe(5);
  });

  test('nothing without steps', async () => {
    await render(<ProgressSteps steps={[]} />);
    expect(byRole('list')).toHaveLength(0);
  });
});
