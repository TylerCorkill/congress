import { afterEach, describe, expect, test } from '@jest/globals';
import { Dimensions } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { HUB } from '@congress/core/browse/collection';
import { currentCongress } from '@congress/core/format';
import { HubScreen } from './BrowseScreens';

const start = Dimensions.get('window');
let stub: FetchStub;
afterEach(async () => {
  await act(() => Dimensions.set({ window: start }));
  stub?.restore();
});
const sized = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));

const links = HUB.flatMap((s) => s.links);
const counting = (count: number) => ({ body: { pagination: { count } } });
/** Each hub link's test id: its collection key, else its title as a slug. */
const IDS = [
  'bills', 'amendments', 'summaries', 'laws',
  'all-members',
  'all-roll-calls', 'house', 'senate',
  'committees', 'reports', 'prints', 'meetings', 'hearings',
  'nominations', 'treaties', 'senate-communications',
  'daily-record', 'bound-record', 'crs', 'house-communications', 'requirements', 'congresses',
].map((k) => `collection-${k}`);
const rows = () => screen.getAllByTestId(/^collection-/);
const names = () => rows().map((r) => r.props.accessibilityLabel as string);
const frameTitles = () => screen.getAllByRole('header').map((h) => h.props.children).slice(1);

describe('HubScreen', () => {
  test.each(
    [320, 390, 820].flatMap((w) => [1, Math.fround(1.3), 2].map((s) => [w, s] as const)),
  )('at %d and text size %d: every list, its count, and columns that fit', async (width, fontScale) => {
    await sized(width, fontScale);
    stub = stubFetch({ 're:^/api/cg/': counting(123456) });
    const { navigator } = await renderWithStore(<HubScreen />);
    expect(screen.getByRole('header', { name: 'All collections' })).toBeTruthy();
    expect(screen.getByText('Everything on this site, by section.')).toBeTruthy();
    expect(frameTitles()).toEqual(HUB.map((s) => s.name));
    expect(rows().map((r) => r.props.testID)).toEqual(IDS);
    const large = fontScale > 1;
    expect(screen.getAllByTestId('hub-row')).toHaveLength(width >= 700 && !large ? 3 : 6);
    await screen.findByRole('link', { name: 'Congresses, 123,456' });
    for (const r of rows()) expect(r).toHaveStyle({ minHeight: 44, flexWrap: 'wrap' });
    for (const r of rows()) await fireEvent.press(r);
    expect((navigator.push as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((c) => c[0])).toEqual(links.map((l) => l.href));
  });

  test('three frames across from 1100', async () => {
    await sized(1200);
    stub = stubFetch({ 're:^/api/cg/': counting(1) });
    await renderWithStore(<HubScreen />);
    expect(screen.getAllByTestId('hub-row')).toHaveLength(2);
  });

  test('a count that fails is left out, and only that one', async () => {
    stub = stubFetch({ 're:^/api/cg/': counting(5), [`/api/cg/amendment/${currentCongress()}`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<HubScreen />);
    await waitFor(() => expect(names().filter((n) => n.endsWith(', 5'))).toHaveLength(18));
    expect(screen.getByRole('link', { name: 'Amendments' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('the demo key asks for nothing', async () => {
    stub = stubFetch({});
    await renderWithStore(<HubScreen />, { config: { demoKey: true } });
    expect(names()).toEqual(links.map((l) => l.title));
    expect(stub.calls).toEqual([]);
  });
});
