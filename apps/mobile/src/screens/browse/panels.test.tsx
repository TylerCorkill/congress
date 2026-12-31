import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { ActionsPanel, MemberCards, TextPanel } from './parts';
import { ItemList, SubList } from './rows';
import { ListPanel, ListRow, PanelState } from './kit';

const initial = Dimensions.get('window');
const size = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));
afterEach(async () => {
  await act(() => Dimensions.set({ window: initial }));
  jest.clearAllMocks();
});

const cfg = { row: (x: { n: number }) => ({ num: String(x.n), title: `Item ${x.n}` }), keyOf: (x: { n: number }) => String(x.n) } as never;
const hrefFor = (o: number) => `/x?o=${o}`;

describe('ListPanel and PanelState', () => {
  test('a heading, the lines under it and rows; loading, a failure with and without a retry, then the content', async () => {
    const retry = jest.fn();
    await renderWithStore(
      <>
        <ListPanel title="Witnesses" blurb="2">
          <ListRow first>{null}</ListRow>
          <ListRow>{null}</ListRow>
        </ListPanel>
        <PanelState state={{ loading: true }}>{() => null}</PanelState>
        <PanelState state={{ loading: false, error: new Error('down') }} onRetry={retry}>
          {() => null}
        </PanelState>
        <PanelState state={{ loading: false, error: new Error('gone') }}>{() => null}</PanelState>
      </>,
    );
    expect(screen.getByRole('header', { name: 'Witnesses' })).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.getByText('gone')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});

describe('SubList', () => {
  test('empty, then a full list; pages by "Next page", and by "Older" when the source runs oldest first', async () => {
    await renderWithStore(<ItemList items={[]} cfg={cfg} details={new Map()} />);
    expect(screen.getByText('Nothing found.')).toBeTruthy();
    const a = await renderWithStore(<SubList cfg={cfg} offset={0} hrefFor={hrefFor} deps={[1]} empty="E" fetchPage={async () => ({ items: [{ n: 2 }], total: 120 })} />);
    expect(await screen.findByText('Item 2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Next page' }));
    expect(a.navigator.push).toHaveBeenCalledWith('/x?o=50', { scroll: false });
    const b = await renderWithStore(<SubList cfg={cfg} oldestFirst offset={50} hrefFor={hrefFor} deps={[2]} empty="E" fetchPage={async () => ({ items: [{ n: 3 }], total: 120 })} />);
    expect(await screen.findByText('Item 3')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Older' }));
    expect(b.navigator.push).toHaveBeenCalledWith('/x?o=100', { scroll: false });
    await fireEvent.press(screen.getByRole('link', { name: 'Newer' }));
    expect(b.navigator.push).toHaveBeenCalledWith('/x?o=0', { scroll: false });
  });

  test('a page that fails is loaded again by "Try again", at the same offset', async () => {
    let fail = true;
    const fetchPage = jest.fn(async (_d: unknown, offset: number) => {
      if (fail) throw new Error('bad page');
      return { items: [{ n: offset }], total: 120 };
    });
    await renderWithStore(<SubList cfg={cfg} offset={40} hrefFor={hrefFor} deps={[3]} empty="E" fetchPage={fetchPage as never} />);
    expect(await screen.findByText('bad page')).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Item 40')).toBeTruthy();
    expect(fetchPage.mock.calls.map((c) => c[1])).toEqual([40, 40]);
  });
});

describe('ActionsPanel', () => {
  const data = [
    { actionDate: '2025-01-02', actionTime: '10:30:00', text: 'Passed H.R. 1', type: 'Floor', committee: { name: 'Judiciary' }, sourceSystem: { name: 'Senate' } },
    { actionDate: '2025-01-02', text: 'Passed H.R. 1' },
    { actionDate: '2025-01-01', text: 'Introduced' },
  ];

  test('each action once, with its time, kind, committee and source; a citation is a link', async () => {
    const { navigator } = await renderWithStore(<ActionsPanel congress={119} state={{ loading: false, data }} />);
    expect(screen.getByText('2 actions')).toBeTruthy();
    expect(screen.getByText('10:30 · Floor · Judiciary · Senate')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'H.R. 1' }));
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/1', undefined);
  });

  test('one action, none, loading and failed', async () => {
    const retry = jest.fn();
    await renderWithStore(
      <>
        <ActionsPanel congress={119} state={{ loading: false, data: [data[2]!] }} />
        <ActionsPanel congress={119} title="Empty" state={{ loading: false, data: [] }} />
        <ActionsPanel congress={119} title="Loading" state={{ loading: true }} />
        <ActionsPanel congress={119} title="Failed" state={{ loading: false, error: new Error('down') }} onRetry={retry} />
      </>,
    );
    expect(screen.getByText('1 action')).toBeTruthy();
    expect(screen.getByText('No actions recorded.')).toBeTruthy();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('0 actions')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
  });
});

describe('MemberCards', () => {
  const list = [
    { bioguideId: 'A', fullName: 'Rep. A [D-CA-1]', party: 'D', state: 'CA', district: 1, sponsorshipDate: '2025-01-01' },
    { bioguideId: 'B', firstName: 'B', lastName: 'C', party: 'R', state: 'TX', sponsorshipWithdrawnDate: '2025-02-01' },
    { bioguideId: 'C', fullName: 'Sen. D', party: 'I' },
    { bioguideId: 'D', fullName: 'Rep. E' },
  ];

  test('the party and state in words; no party, no party word; a name links to the member', async () => {
    const { navigator } = await renderWithStore(<MemberCards list={list} />);
    expect(screen.getByRole('link', { name: 'Rep. A, Democrat, California, district 1 · joined Jan 1, 2025' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sen. D, Independent' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Rep. E' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'B C, Republican, Texas · withdrew Feb 1, 2025' }));
    expect(navigator.push).toHaveBeenCalledWith('/member/B', undefined);
  });

  test.each([
    [320, 1, 1],
    [390, 1, 1],
    [820, 1, 2],
    [820, 1.3, 2],
    [820, 2, 1],
    [390, 2, 1],
  ])('at %i wide and text size %d it reads down %i column(s)', async (width, fontScale, columns) => {
    await size(width, fontScale);
    await renderWithStore(<MemberCards list={list} />);
    expect(screen.getAllByTestId('name-column')).toHaveLength(columns);
  });

  test('a state code with no name is shown as it is', async () => {
    await renderWithStore(<MemberCards list={[{ bioguideId: 'Z', fullName: 'Rep. Z', state: 'ZZ' }]} />);
    expect(screen.getByRole('link', { name: 'Rep. Z, ZZ' })).toBeTruthy();
  });

  test('nobody draws no names', async () => {
    await renderWithStore(<MemberCards />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('TextPanel', () => {
  test('links, the "nothing published" line, loading and a failure', async () => {
    const retry = jest.fn();
    await renderWithStore(
      <>
        <TextPanel title="Transcript" list={[{ label: 'PDF', url: 'https://www.congress.gov/x.pdf' }]} />
        <TextPanel list={[{ url: 'javascript:alert(1)' }]} />
        <TextPanel title="Loading" list={[]} loading />
        <TextPanel title="Failed" list={[]} error={new Error('down')} onRetry={retry} />
      </>,
    );
    expect(screen.getByText('Opens on govinfo or congress.gov')).toBeTruthy();
    expect(screen.getByText('No text has been published for this record yet.')).toBeTruthy();
    expect(screen.getByText('Loading…')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /PDF/ }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.congress.gov/x.pdf');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(retry).toHaveBeenCalled());
  });
});
