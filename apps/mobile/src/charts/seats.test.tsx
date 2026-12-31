import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { houseVote355Members, senateVote301, voteMember } from '@congress/test-utils/fixtures/senate';
import { seatScene, seatTable } from '@congress/core/charts/seats';
import { partyTotalsOf, type VoteMember } from '@congress/core/votes';
import { colors } from '@congress/ui/tokens';
import { SeatChart } from './seats';

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] };
/** Every host element under `node`, itself included, in the order drawn. */
const all = (node: Node): Node[] => [node, ...node.children.flatMap((c) => (typeof c === 'string' ? [] : all(c)))];
const tree = () => all(screen.container as unknown as Node);
const circles = () => tree().filter((n) => /circle/i.test(n.type));
const measure = () => fireEvent(screen.getByRole('image'), 'layout', { nativeEvent: { layout: { width: 358, height: 40, x: 0, y: 0 } } });
const hidden = { includeHiddenElements: true };
const legend = () => screen.getByTestId('seat-legend', hidden) as unknown as Node;
const legendTexts = () =>
  all(legend())
    .flatMap((n) => n.children)
    .filter((c): c is string => typeof c === 'string');

describe('SeatChart', () => {
  test.each([
    ['Senate vote 301', senateVote301().members, ['Democrat, no', 'Independent, no', 'Republican, yes', 'Not voting']],
    ['House vote 355', houseVote355Members(), ['Democrat, yes', 'Independent, yes', 'Republican, yes', 'Republican, no', 'Not voting']],
  ])('%s: once measured, one circle per member, the shared description and legend', async (_, members: VoteMember[], texts) => {
    await render(<SeatChart members={members} />);
    expect(circles()).toHaveLength(0);
    await measure();
    const scene = seatScene(partyTotalsOf(members), 358);
    expect(screen.getAllByRole('image')).toHaveLength(1);
    expect(screen.getByRole('image').props.accessibilityLabel).toBe(scene.label);
    expect(circles()).toHaveLength(members.length);
    expect(circles().map((c) => [c.props.cx, c.props.cy, c.props.r])).toEqual(scene.marks.map((m) => (m.kind === 'circle' ? [m.cx, m.cy, m.r] : [])));
    expect(legendTexts()).toEqual(texts);
  });

  test('the table button follows the image and legend, and opens the shared table', async () => {
    const members = senateVote301().members;
    await render(<SeatChart members={members} />);
    const at = (found: unknown) => tree().indexOf(found as Node);
    const button = screen.getByRole('button', { name: 'View as table' });
    expect(at(screen.getByRole('image'))).toBeLessThan(at(legend()));
    expect(at(legend())).toBeLessThan(at(button));
    await fireEvent.press(button);
    const table = seatTable(partyTotalsOf(members));
    expect(screen.getByLabelText(table.caption)).toBeTruthy();
    for (const row of table.rows) expect(screen.getByLabelText(row.map((c, i) => `${table.columns[i]}: ${c}`).join(', '))).toBeTruthy();
  });

  test('swatches: a filled dot, a 3pt ring and a small gray dot, in text that wraps and keeps growing with the system size', async () => {
    await render(<SeatChart members={[voteMember(), voteMember({ party: 'R', vote: 'No' }), voteMember({ vote: 'Present' })]} />);
    const items = legend().children as Node[];
    const swatch = (i: number) => StyleSheet.flatten((items[i].children[0] as Node).props.style as never) as Record<string, unknown>;
    expect(swatch(0)).toMatchObject({ width: 14, backgroundColor: colors.light.dem });
    expect(swatch(1)).toMatchObject({ width: 14, borderWidth: 3, borderColor: colors.light.rep });
    expect(swatch(1).backgroundColor).toBeUndefined();
    expect(swatch(2)).toMatchObject({ width: 7, backgroundColor: colors.light.muted });
    expect(StyleSheet.flatten(legend().props.style as never)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' });
    expect(screen.getByText('Present', hidden).props.maxFontSizeMultiplier).toBeGreaterThan(2.5);
  });

  test.each([
    ['no members', []],
    ['nobody voting yes or no', [voteMember({ vote: 'Present' }), voteMember({ vote: 'Not Voting' })]],
  ])('%s: nothing at all', async (_, members: VoteMember[]) => {
    await render(<SeatChart members={members} />);
    expect(screen.queryByRole('image')).toBeNull();
    expect(screen.queryByTestId('seat-legend', hidden)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
