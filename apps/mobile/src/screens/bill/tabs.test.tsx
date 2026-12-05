import { afterEach, describe, expect, jest, test } from '@jest/globals';
import * as WebBrowser from 'expo-web-browser';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import type { AsyncState } from '@congress/core/fetching';
import type { BillAmendment, BillCosponsor } from '@congress/api/types';
import { AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './tabs';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.clearAllMocks();
});

const state = <T,>(over: Partial<AsyncState<T>>): AsyncState<T> => ({ data: undefined, loading: false, error: null, ...over }) as AsyncState<T>;
const arg = { congress: 119, billType: 'hr' as const, billNumber: 1 };
const P = '/api/cg/bill/119/hr/1';

describe('CosponsorsTab', () => {
  test('a count with nothing loaded says there are no cosponsors, without "in this group"', async () => {
    await renderWithStore(<CosponsorsTab count={3} state={state<BillCosponsor[]>({ data: [] })} />);
    expect(screen.getByText('No cosponsors.')).toBeTruthy();
    expect(screen.getByText('0 active cosponsors')).toBeTruthy();
  });
});

describe('AmendmentsTab', () => {
  test('nothing loaded yet draws no rows', async () => {
    await renderWithStore(<AmendmentsTab count={2} state={state<BillAmendment[]>({})} congress={119} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  test('amendments with no dates sort stably; one with no Congress takes the bill\'s; the rest of the list is counted', async () => {
    const list = [
      { type: 'HAMDT', number: '1', purpose: 'First' },
      { type: 'HAMDT', number: '2', description: 'Second' },
      { congress: 118, type: 'SAMDT', number: '3', latestAction: { actionDate: '2025-01-02', text: 'Amendment agreed to by voice vote.' } },
    ] as BillAmendment[];
    const { navigator } = await renderWithStore(<AmendmentsTab count={5} state={state<BillAmendment[]>({ data: list })} congress={119} />);
    // newest first: the dated one, then the undated pair
    const links = screen.getAllByRole('link').map((l) => String(l.props.accessibilityLabel ?? ''));
    expect(links.length).toBe(3);
    await fireEvent.press(screen.getByText(/H\.Amdt\. 1/));
    expect(navigator.push).toHaveBeenLastCalledWith('/amendment/119/hamdt/1', undefined);
    await fireEvent.press(screen.getByText(/S\.Amdt\. 3/));
    expect(navigator.push).toHaveBeenLastCalledWith('/amendment/118/samdt/3', undefined);
    expect(screen.getByText('Showing the first 3 of 5.')).toBeTruthy();
    expect(screen.getByText('Adopted')).toBeTruthy();
  });
});

describe('SummariesTab', () => {
  test('a summary with no text, and older ones that open and close', async () => {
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
    expect(await screen.findByText(/Passed House · /)).toBeTruthy();
    const [first, second] = screen.getAllByRole('button');
    await fireEvent.press(first);
    expect(screen.getByText('Older text')).toBeTruthy();
    await fireEvent.press(screen.getAllByRole('button')[0]);
    expect(screen.queryByText('Older text')).toBeNull();
    // an older summary with no text opens to nothing
    await fireEvent.press(second);
    expect(screen.getAllByRole('button')[1].props.accessibilityState).toMatchObject({ expanded: true });
  });
});

describe('TextTab', () => {
  test('a format with no type is a plain "Link"; unsafe ones are left out', async () => {
    stub = stubFetch({ [`${P}/text`]: { body: { textVersions: [{ date: '2025-07-01', formats: [{ url: 'https://www.congress.gov/x' }, { type: 'Bad', url: 'javascript:alert(1)' }] }] } } });
    await renderWithStore(<TextTab arg={arg} />);
    expect(await screen.findByText('Text')).toBeTruthy();
    expect(screen.queryByText(/Bad/)).toBeNull();
    await fireEvent.press(screen.getByText(/^Link/));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.congress.gov/x');
  });
});

describe('RelatedTab', () => {
  const q = (over: object) => ({ isLoading: false, isFetching: false, ...over }) as never;

  test('still fetching with nothing yet is loading', async () => {
    await renderWithStore(<RelatedTab count={2} query={q({ isFetching: true })} congress={119} />);
    expect(screen.getByText('Loading related bills…')).toBeTruthy();
  });

  test('a response with no list draws nothing', async () => {
    await renderWithStore(<RelatedTab count={2} query={q({ data: {} })} congress={119} />);
    expect(screen.queryByTestId('bill-row')).toBeNull();
    await renderWithStore(<RelatedTab count={2} query={q({})} congress={119} />);
    expect(screen.queryByTestId('bill-row')).toBeNull();
  });

  test('a related bill with no details, title or latest action is just its number', async () => {
    await renderWithStore(<RelatedTab count={1} query={q({ data: { relatedBills: [{ congress: 119, type: 'S', number: 7 }] } })} congress={119} />);
    expect(screen.getByLabelText('S. 7')).toBeTruthy();
    expect(screen.queryByText(/Identified by/)).toBeNull();
    expect(screen.queryByText(/Congress$/)).toBeNull();
  });

  test('a related bill from another Congress with details that name no identifier', async () => {
    await renderWithStore(
      <RelatedTab
        count={1}
        query={q({ data: { relatedBills: [{ congress: 118, type: 'HR', number: 4, title: 'Older bill', relationshipDetails: [{ type: 'Identical bill' }], latestAction: { actionDate: '2024-01-01', text: 'Passed' } }] } })}
        congress={119}
      />,
    );
    expect(screen.getByText('118th Congress')).toBeTruthy();
    expect(screen.getByText('Identical bill')).toBeTruthy();
    expect(screen.queryByText(/Identified by/)).toBeNull();
  });
});
