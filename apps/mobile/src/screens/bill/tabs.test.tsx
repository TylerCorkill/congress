import { afterEach, describe, expect, jest, test } from '@jest/globals';
import * as WebBrowser from 'expo-web-browser';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { Dimensions, StyleSheet } from 'react-native';
import { BILL_TAB_WORDS as WORDS } from '@congress/core/views/billWords';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import type { AsyncState } from '@congress/core/fetching';
import type { BillAmendment, BillCosponsor } from '@congress/api/types';
import { AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './tabs';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const state = <T,>(over: Partial<AsyncState<T>>): AsyncState<T> => ({ data: undefined, loading: false, error: null, ...over }) as AsyncState<T>;
const arg = { congress: 119, billType: 'hr' as const, billNumber: 1 };
const P = '/api/cg/bill/119/hr/1';

const at = (width: number, fontScale = 1) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 2, fontScale });
const failed = { message: 'down' } as never;
const co = (id: string, party: string, extra: object = {}) => ({ bioguideId: id, fullName: `Rep. ${id} [${party}-PA-15]`, party, state: 'PA', district: 15, sponsorshipDate: '2025-01-10', ...extra }) as BillCosponsor;

describe('CosponsorsTab', () => {
  test('loading, failed and empty each say so', async () => {
    const { rerender } = await renderWithStore(<CosponsorsTab count={3} state={state<BillCosponsor[]>({ loading: true })} />);
    expect(screen.getByText(WORDS.cosponsors.loading)).toBeTruthy();
    await rerender(<CosponsorsTab count={3} state={state<BillCosponsor[]>({ error: failed })} />);
    expect(screen.getByText('Cosponsors didn’t load')).toBeTruthy();
    expect(screen.getByText('down')).toBeTruthy();
    await rerender(<CosponsorsTab count={0} state={state<BillCosponsor[]>({})} />);
    expect(screen.getByText('No cosponsors.')).toBeTruthy();
  });

  test('a count with nothing loaded says there are no active cosponsors', async () => {
    await renderWithStore(<CosponsorsTab count={3} state={state<BillCosponsor[]>({})} />);
    expect(screen.getByText('0 active cosponsors')).toBeTruthy();
    expect(screen.getByText('No active cosponsors.')).toBeTruthy();
  });

  test('names with party in words, each a link; the filter keeps withdrawn ones apart', async () => {
    const list = [co('A', 'R', { isOriginalCosponsor: true }), co('B', 'D'), co('C', 'I'), co('D', 'D', { sponsorshipWithdrawnDate: '2025-03-01' })];
    const { navigator } = await renderWithStore(<CosponsorsTab count={4} state={state<BillCosponsor[]>({ data: list })} />);
    expect(screen.getByText('Republican, Pennsylvania, district 15')).toBeTruthy();
    expect(screen.getByText('original cosponsor, joined Jan 10, 2025')).toBeTruthy();
    expect(screen.getAllByTestId('member-row')).toHaveLength(3);
    await fireEvent.press(screen.getAllByTestId('member-row')[0]);
    expect(navigator.push).toHaveBeenLastCalledWith('/member/A', undefined);
    await fireEvent.press(screen.getByRole('radio', { name: 'Independents' }));
    expect(screen.getAllByTestId('member-row')).toHaveLength(1);
    await fireEvent.press(screen.getByRole('radio', { name: 'Withdrawn 1' }));
    expect(screen.getByText('withdrew Mar 1, 2025')).toBeTruthy();
  });

  test.each([
    [390, 1, '100%'],
    [820, 1, '50%'],
    [1180, 1, `${100 / 3}%`],
    [1180, 2, '100%'],
  ])('at %i points and font scale %i a name takes %s of the row', async (width, fontScale, share) => {
    at(width, fontScale);
    await renderWithStore(<CosponsorsTab count={1} state={state<BillCosponsor[]>({ data: [co('A', 'R')] })} />);
    let node = screen.getByTestId('member-row').parent;
    while (node && StyleSheet.flatten(node.props.style)?.width === undefined) node = node.parent;
    expect(StyleSheet.flatten(node!.props.style).width).toBe(share);
  });
});

describe('AmendmentsTab', () => {
  test('loading, failed and empty each say so', async () => {
    const { rerender } = await renderWithStore(<AmendmentsTab count={2} state={state<BillAmendment[]>({ loading: true })} congress={119} />);
    expect(screen.getByText(WORDS.amendments.loading)).toBeTruthy();
    await rerender(<AmendmentsTab count={2} state={state<BillAmendment[]>({ error: failed })} congress={119} />);
    expect(screen.getByText('Amendments didn’t load')).toBeTruthy();
    await rerender(<AmendmentsTab count={0} state={state<BillAmendment[]>({})} congress={119} />);
    expect(screen.getByText('No amendments.')).toBeTruthy();
  });

  test('nothing loaded yet draws no rows', async () => {
    await renderWithStore(<AmendmentsTab count={2} state={state<BillAmendment[]>({})} congress={119} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  test("outcomes in words, one 44pt link each, the Congress from the bill and the rest counted", async () => {
    const list = [
      { type: 'HAMDT', number: '1', purpose: 'First (R-PA)' },
      { type: 'HAMDT', number: '2', description: 'Second' },
      { congress: 118, type: 'SAMDT', number: '3', latestAction: { actionDate: '2025-01-02', text: 'Amendment agreed to by voice vote.' } },
    ] as BillAmendment[];
    const { navigator } = await renderWithStore(<AmendmentsTab count={5} state={state<BillAmendment[]>({ data: list })} congress={119} />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(3);
    for (const l of links) expect(StyleSheet.flatten(l.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await fireEvent.press(screen.getByText('H.Amdt. 1'));
    expect(navigator.push).toHaveBeenLastCalledWith('/amendment/119/hamdt/1', undefined);
    await fireEvent.press(screen.getByText('S.Amdt. 3'));
    expect(navigator.push).toHaveBeenLastCalledWith('/amendment/118/samdt/3', undefined);
    expect(screen.getByText('First (R-\u2060PA)')).toBeTruthy();
    expect(screen.getByText('Showing the first 3 of 5.')).toBeTruthy();
    expect(screen.getByText('Adopted')).toBeTruthy();
  });
});

describe('SummariesTab', () => {
  test('loading, failed and empty each say so', async () => {
    stub = stubFetch({ [`${P}/summaries`]: { body: { summaries: [] } } });
    const release = stub.hold();
    await renderWithStore(<SummariesTab arg={arg} />);
    expect(screen.getByText(WORDS.summaries.loading)).toBeTruthy();
    release();
    expect(await screen.findByText(WORDS.summaries.empty)).toBeTruthy();
    await screen.unmount();
    stub.restore();
    stub = stubFetch({ [`${P}/summaries`]: { status: 500, body: { error: 'down' } } });
    await renderWithStore(<SummariesTab arg={arg} />);
    expect(await screen.findByText('Summaries didn’t load')).toBeTruthy();
  });

  test('older summaries open with "Show" and close with "Hide"', async () => {
    stub = stubFetch({
      [`${P}/summaries`]: {
        body: {
          summaries: [
            { updateDate: '2025-03-01', actionDate: '2025-03-01', actionDesc: 'Passed House' },
            { updateDate: '2025-02-01', actionDate: '2025-02-01', text: '<p>Older text</p>' },
            { updateDate: '2025-01-01', actionDate: '2025-01-01' },
          ],
        },
      },
    });
    await renderWithStore(<SummariesTab arg={arg} />);
    expect(await screen.findByText('Passed House, Mar 1, 2025. From the Congressional Research Service.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Summary, Feb 1, 2025, Show' }));
    expect(screen.getByText('Older text')).toBeTruthy();
    expect(screen.getByText('Hide')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Summary, Feb 1, 2025, Hide' }));
    expect(screen.queryByText('Older text')).toBeNull();
    // an older summary with no text opens to nothing
    await fireEvent.press(screen.getByRole('button', { name: 'Summary, Jan 1, 2025, Show' }));
    expect(screen.getByRole('button', { name: 'Summary, Jan 1, 2025, Hide' }).props.accessibilityState).toMatchObject({ expanded: true });
  });
});

describe('TextTab', () => {
  test('loading, failed and empty each say so', async () => {
    stub = stubFetch({ [`${P}/text`]: { body: { textVersions: [] } } });
    const release = stub.hold();
    await renderWithStore(<TextTab arg={arg} />);
    expect(screen.getByText(WORDS.text.loading)).toBeTruthy();
    release();
    expect(await screen.findByText('No text published yet.')).toBeTruthy();
    await screen.unmount();
    stub.restore();
    stub = stubFetch({ [`${P}/text`]: { status: 500, body: { error: 'down' } } });
    await renderWithStore(<TextTab arg={arg} />);
    expect(await screen.findByText('Text versions didn’t load')).toBeTruthy();
  });

  test('a format with no type is a plain "Link"; unsafe ones are left out', async () => {
    stub = stubFetch({ [`${P}/text`]: { body: { textVersions: [{ date: '2025-07-01', formats: [{ url: 'https://www.congress.gov/x' }, { type: 'Bad', url: 'javascript:alert(1)' }] }, { type: 'Enrolled' }] } } });
    await renderWithStore(<TextTab arg={arg} />);
    expect(await screen.findByText('Text')).toBeTruthy();
    expect(screen.queryByText(/Bad/)).toBeNull();
    const link = screen.getByRole('link', { name: 'Link' });
    expect(link.props.accessibilityHint).toBe('Opens outside the app');
    expect(await pressInAll(screen, fireEvent as never)).toBeGreaterThan(0);
    await fireEvent.press(link);
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.congress.gov/x');
  });
});

describe('RelatedTab', () => {
  const q = (over: object) => ({ isLoading: false, isFetching: false, ...over }) as never;

  test('loading, failed and empty each say so', async () => {
    const { rerender } = await renderWithStore(<RelatedTab count={2} query={q({ isFetching: true })} congress={119} />);
    expect(screen.getByText(WORDS.related.loading)).toBeTruthy();
    await rerender(<RelatedTab count={2} query={q({ error: failed })} congress={119} />);
    expect(screen.getByText('Related bills didn’t load')).toBeTruthy();
    await rerender(<RelatedTab count={0} query={q({})} congress={119} />);
    expect(screen.getByText('No related bills.')).toBeTruthy();
  });

  test('a response with no list draws nothing', async () => {
    const { rerender } = await renderWithStore(<RelatedTab count={2} query={q({ data: {} })} congress={119} />);
    expect(screen.queryByTestId('bill-row')).toBeNull();
    await rerender(<RelatedTab count={2} query={q({})} congress={119} />);
    expect(screen.queryByTestId('bill-row')).toBeNull();
  });

  test('a related bill without a title is linked by its number', async () => {
    const { navigator } = await renderWithStore(<RelatedTab count={1} query={q({ data: { relatedBills: [{ congress: 119, type: 'S', number: 7 }] } })} congress={119} />);
    await fireEvent.press(screen.getByTestId('bill-row'));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/s/7');
    expect(screen.getAllByText('S. 7')).toHaveLength(1);
    expect(screen.queryByText(/Identified by/)).toBeNull();
  });

  test('the number, the relationship and who says so, the latest action and its day', async () => {
    await renderWithStore(
      <RelatedTab
        count={1}
        query={q({ data: { relatedBills: [{ congress: 118, type: 'HR', number: 4, title: 'Older bill', relationshipDetails: [{ type: 'Identical bill', identifiedBy: 'CRS' }], latestAction: { actionDate: '2024-01-01', text: 'Passed' } }] } })}
        congress={119}
      />,
    );
    for (const words of ['H.R. 4, 118th Congress', 'Older bill', 'Identical bill · Identified by CRS', 'Passed', 'Jan 1, 2024']) expect(screen.getByText(words)).toBeTruthy();
  });
});
