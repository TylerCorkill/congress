import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, ScrollView, StyleSheet, type ScaledSize } from 'react-native';
import { fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { fingerprint, fpBill, fpMember } from '@congress/test-utils/fixtures/fingerprint';
import { byPartyRows, compareRows, delegationRows, shareOfAreasRows, stateTiles } from '@congress/core/charts/fingerprint';
import { cut, type Fingerprint, type FPScope } from '@congress/core/fingerprint';
import { displayName } from '@congress/core/format';
import { useFingerprintView } from '@congress/core/views/fingerprint';
import { FingerprintMembers, FingerprintSections } from './sections';

let stub: FetchStub;
let congress = 100;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const sizes = (width: number, fontScale = 1) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 800, scale: 2, fontScale } as ScaledSize);

// Two Texans with bills in two areas over the fixture's six, so every section has rows.
const data = (over: Partial<Fingerprint> = {}) => {
  const base = fingerprint(over);
  const extra = Array.from({ length: 40 }, (_, i) => fpBill({ member: i % 3, number: String(500 + i), area: i % 2 }));
  return { ...base, bills: over.bills ?? [...base.bills, ...extra] };
};

function Harness({ n, scope }: { n: number; scope: FPScope }) {
  const v = useFingerprintView({ congress: n, scope, area: '', offset: 0 });
  if (!v.view) return null;
  return (
    <ScrollView>
      <FingerprintSections view={v.view} scope={v.scope} href={v.href} />
      <FingerprintMembers view={v.view} />
    </ScrollView>
  );
}

// each Congress is loaded once and kept, so every test asks for its own
async function show(scope: Partial<FPScope> = {}, fp: Fingerprint = data()) {
  const n = ++congress;
  stub?.restore();
  stub = stubFetch({ [`/api/fingerprint/${n}`]: { body: fp } });
  const all = { party: '', state: '', chamber: '', ...scope } as FPScope;
  const view = await renderWithStore(<Harness n={n} scope={all} />);
  await waitFor(() => expect(screen.queryAllByRole('header').length).toBeGreaterThan(0));
  return { ...view, fp, scope: all, ...cut(fp, all) };
}

// the map measures its own width before drawing the grid
async function layoutMap(width: number) {
  const [map] = screen.root!.queryAll((node) => typeof node.props.onLayout === 'function');
  await fireEvent(map as never, 'layout', { nativeEvent: { layout: { width } } });
}
const headings = () => screen.getAllByRole('header').map((h) => h.props.children);
const text = () => JSON.stringify(screen.toJSON());

describe('the fingerprint’s sections', () => {
  test('the whole Congress: the map, then By party with its split, bars and links', async () => {
    const { fp, members, bills, navigator } = await show();
    expect(headings()).toEqual(['By state', 'By party']);
    expect(screen.queryByTestId('member-row')).toBeNull();
    const counts = bills.reduce<Record<string, number>>((c, b) => ((c[fp.members[b.member]!.party] = (c[fp.members[b.member]!.party] ?? 0) + 1), c), {});
    expect(screen.getByLabelText(`Democrats: ${counts.D}`)).toBeTruthy();
    expect(screen.getByLabelText(`Republicans: ${counts.R}`)).toBeTruthy();
    expect(screen.getByLabelText(`Independents: ${counts.I}`)).toBeTruthy();
    for (const row of byPartyRows(fp, bills).rows) expect(screen.getAllByText(row.label).length).toBeGreaterThan(0);
    expect(screen.getByText('Independents sponsored 1 bill, not shown here.')).toBeTruthy();
    for (const [name, party] of [['Democrats’ fingerprint', 'D'], ['Republicans’ fingerprint', 'R'], ['Independents’ fingerprint', 'I']]) {
      await fireEvent.press(screen.getByRole('link', { name }));
      expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining(`party=${party}`), undefined);
    }

    // the map opens on totals, and a state opens its own fingerprint
    expect(screen.getByRole('radio', { name: 'Total' }).props.accessibilityState).toEqual({ checked: true });
    await layoutMap(358);
    const tx = () => screen.getByRole('link', { name: /^TX / });
    const total = stateTiles(fp, members, bills, '', 'total', (s) => s).find((t) => t.code === 'TX')!;
    expect(tx().props.accessibilityLabel).toBe(`TX ${total.text}. ${total.label}`);
    expect(screen.getByLabelText('Measure').props.accessibilityRole).toBe('radiogroup');
    await fireEvent.press(screen.getByRole('radio', { name: 'Per member' }));
    const per = stateTiles(fp, members, bills, '', 'per', (s) => s).find((t) => t.code === 'TX')!;
    expect(tx().props.accessibilityLabel).toBe(`TX ${per.text}. ${per.label}`);
    await fireEvent.press(tx());
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('state=TX'), undefined);
  });

  test.each(['D', 'R', 'I'] as const)('party %s: the map, then its share of each area', async (party) => {
    const { fp, bills } = await show({ party });
    expect(headings()).toEqual(['By state', 'Share of each area']);
    const rows = shareOfAreasRows(fp, bills, fp.bills);
    expect(rows.length).toBe(2);
    for (const r of rows) expect(screen.getByText(r.label)).toBeTruthy();
    expect(screen.getByText('The line marks half.')).toBeTruthy();
    // a state with nobody of the party in it
    await layoutMap(358);
    expect(screen.getByRole('link', { name: /^WY \. Wyoming: no .* in the delegation/ })).toBeTruthy();
  });

  test('Texas: the comparison, the two-sided bars without a split, then its members', async () => {
    const { fp, members, bills, scope, navigator } = await show({ state: 'TX' });
    expect(headings()).toEqual(['Compared with the whole Congress', 'By party', 'Delegation']);
    expect(screen.queryByTestId('split-D', { includeHiddenElements: true })).toBeNull();
    for (const r of compareRows(fp, bills, cut(fp, { ...scope, state: '' }).bills).rows) expect(screen.getAllByText(r.label).length).toBeGreaterThan(0);
    const rows = delegationRows(fp, members, bills);
    const shown = screen.getAllByTestId('member-row');
    // commas, not dots
    expect(rows[0]!.line).toMatch(/^(Senate|House, District 19), most in /);
    for (const r of rows) expect(screen.getByText(`${r.n} bills, ${r.line}`)).toBeTruthy();
    expect(screen.getAllByText(/^\(R\W+TX\)$/)).toHaveLength(rows.length);
    expect(shown.map((r) => r.props.accessibilityLabel)).toEqual(
      rows.map((r) => `${displayName(r.m.name)}, Republican, Texas, ${r.n} bills, ${r.line}`),
    );
    await fireEvent.press(shown[0]!);
    expect(navigator.push).toHaveBeenLastCalledWith(`/member/${rows[0]!.m.bioguideId}`, undefined);
  });

  test('Texas Republicans: the comparison with all Republicans, then the members', async () => {
    await show({ state: 'TX', party: 'R' });
    expect(headings()).toEqual(['Compared with all Republicans', 'Texas Republicans']);
  });

  test.each(['house', 'senate'] as const)('%s only: its own members and rows', async (chamber) => {
    const { fp, members, bills } = await show({ state: 'TX', chamber });
    expect(headings()[0]).toBe(`Compared with the whole ${chamber === 'house' ? 'House' : 'Senate'}`);
    expect(screen.getAllByTestId('member-row')).toHaveLength(delegationRows(fp, members, bills).length);
    expect(screen.getAllByTestId('member-row')).toHaveLength(1);
  });

  test('a state with nobody in it, one bill, and no independents', async () => {
    await show({ state: 'WY' });
    expect(screen.getByText('No one in this scope.')).toBeTruthy();
    expect(screen.queryByTestId('member-row')).toBeNull();
    await show({}, data({ members: [fpMember()], bills: [fpBill()] }));
    expect(screen.getByText('No Independent sponsored a bill in this scope.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Independents’ fingerprint' })).toBeNull();
    await show({ state: 'OR' }, data({ members: [fpMember()], bills: [fpBill()] }));
    expect(screen.getByTestId('member-row').props.accessibilityLabel).toMatch(/, Democrat, Oregon, 1 bill, Senate, most in Taxation$/);
  });

  test.each([
    [320, 1],
    [390, 1],
    [390, 1.3],
    [390, 2],
    [820, 1],
    [820, 2],
  ])('at %i points and text size %f: full-size rows and nothing wider than the screen', async (width, fontScale) => {
    sizes(width, fontScale);
    const { unmount } = await show({ state: 'TX' });
    const row = StyleSheet.flatten(screen.getAllByTestId('member-row')[0]!.props.style as never) as Record<string, unknown>;
    expect(row.minHeight).toBe(44);
    await unmount();
    await show();
    await layoutMap(width - 32);
    const tile = StyleSheet.flatten(screen.getByRole('link', { name: /^TX / }).props.style as never) as { width: number };
    // a phone's tiles fit its width without their numbers; a tablet's are full size
    if (width < 700) expect(tile.width * 12 + 44).toBeLessThanOrEqual(width - 32);
    else expect(tile.width).toBeGreaterThanOrEqual(44);
    // nothing is wider than the screen
    expect([...text().matchAll(/"width":(\d+)/g)].map((m) => Number(m[1])).filter((w) => w > width)).toEqual([]);
  });
});
