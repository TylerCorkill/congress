import { beforeEach, describe, expect, test } from '@jest/globals';
import type { ComponentProps } from 'react';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen } from '@congress/test-utils/render';
import * as committeeHooks from '@congress/core/browse/committees';
import * as detailHooks from '@congress/core/browse/details';
import { History } from './pageParts';
import { Main, PanelState, RollCallsPanel, SubList } from './shared';
import { HearingView, ReportView } from './committees';

// A control that takes itself away (a pager, "Try again") leaves the keyboard on what replaced it.

jest.mock('@congress/core/browse/details', () => ({
  ...jest.requireActual<object>('@congress/core/browse/details'),
  useCitedRollCall: jest.fn(),
  useSubList: jest.fn(),
}));
jest.mock('@congress/core/browse/committees', () => ({
  ...jest.requireActual<object>('@congress/core/browse/committees'),
  useHearing: jest.fn(),
  useReport: jest.fn(),
}));
const set = (hook: unknown, value: unknown) => (hook as jest.Mock).mockReturnValue(value as never);

const focused = () => {
  expect(document.activeElement).not.toBe(document.body);
  return document.activeElement as HTMLElement;
};
const press = async () => userEvent.click(screen.getByRole('button', { name: 'Try again' }));
const retry = () => {};

beforeEach(() => {
  set(detailHooks.useSubList, undefined);
  set(detailHooks.useCitedRollCall, undefined);
});

describe('a sub-list', () => {
  const props = { offset: 0, cfg: { keyOf: () => 'k', row: () => ({ href: '/x', num: 'EC-1', title: 'A rule' }) }, hrefFor: (o: number) => `/x?o=${o}`, deps: [], empty: 'None', fetchPage: async () => ({ items: [], total: 0 }) } as unknown as ComponentProps<typeof SubList>;
  const page = (q: object, items: object[] = [{}]) => set(detailHooks.useSubList, { q, items, details: new Map(), total: 120, pageSize: 50, pagerLabels: ['Newer', 'Older'] });

  test('after paging, focus is on the new list', () => {
    page({ loading: false });
    const view = renderWithStore(<SubList {...props} offset={0} />);
    screen.getByRole('link', { name: 'Older' }).focus();
    page({ loading: true });
    view.rerender(<SubList {...props} offset={50} />);
    const held = focused();
    page({ loading: false });
    view.rerender(<SubList {...props} offset={50} />);
    expect(focused()).toBe(held);
    expect(held).toHaveTextContent('A rule');
  });

  test('paging leaves a focus that is elsewhere alone', () => {
    page({ loading: false });
    const view = renderWithStore(
      <>
        <button type="button">Elsewhere</button>
        <SubList {...props} offset={0} />
      </>,
    );
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    view.rerender(
      <>
        <button type="button">Elsewhere</button>
        <SubList {...props} offset={50} />
      </>,
    );
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  test('after "Try again", focus is on the list, or on the new error', async () => {
    page({ loading: false, error: 'dead' });
    const view = renderWithStore(<SubList {...props} offset={0} />);
    await press();
    page({ loading: true });
    view.rerender(<SubList {...props} offset={0} />);
    const held = focused();
    page({ loading: false, error: 'dead again' });
    view.rerender(<SubList {...props} offset={0} />);
    expect(focused()).toBe(held);
    expect(held).toHaveTextContent('dead again');
  });
});

test('a panel that was asked for again keeps focus', async () => {
  const at = (state: { loading: boolean; error?: string }) => (
    <PanelState state={state} onRetry={retry}>
      {() => <p>The cosponsors</p>}
    </PanelState>
  );
  const view = renderWithStore(at({ loading: false, error: 'oops' }));
  await press();
  view.rerender(at({ loading: false }));
  expect(focused()).toHaveTextContent('The cosponsors');
});

test('the history keeps focus, under its heading', async () => {
  const at = (state: { loading: boolean; error?: string }, history: object[] = []) => <History title="How it got here" state={state} history={history as never} congress={119} onRetry={retry} />;
  const view = renderWithStore(at({ loading: false, error: 'oops' }));
  await press();
  view.rerender(at({ loading: true }));
  view.rerender(at({ loading: false }, [{ key: '1', date: 'March 3', text: 'Agreed to.' }]));
  expect(focused()).toHaveTextContent('How it got hereMarch 3Agreed to.');
});

test('a cited roll call keeps focus', async () => {
  const cited = (over: object) => set(detailHooks.useCitedRollCall, { href: '/vote', title: 'Senate vote 1', tally: undefined, parties: [], neither: '', failure: 'Could not load it.', retry, ...over });
  cited({ error: 'x', isLoading: false });
  const vref = { chamber: 'Senate', congress: 119, session: 1, roll: 1 } as const;
  const view = renderWithStore(<RollCallsPanel title="Votes" refs={[vref]} loading={false} />);
  await press();
  cited({ isLoading: true });
  view.rerender(<RollCallsPanel title="Votes" refs={[vref]} loading={false} />);
  expect(focused()).toHaveTextContent('Senate vote 1');
});

describe('a whole record', () => {
  const at = (q: { isLoading: boolean; isFetching?: boolean; error?: string; data?: string }) => (
    <main>
      <Main q={{ ...q, refetch: retry }} msg="Loading it…" notFound="Thing not found.">
        {(d) => <h1>{d}</h1>}
      </Main>
    </main>
  );
  const fail = { isLoading: false, error: 'down' };

  test('after "Try again", focus is on the record’s title', async () => {
    const view = renderWithStore(at(fail));
    await press();
    view.rerender(at({ isLoading: true, isFetching: true }));
    view.rerender(at({ isLoading: false, data: 'H.R. 1' }));
    expect(screen.getByRole('heading', { level: 1, name: 'H.R. 1' })).toHaveFocus();
  });

  test('or on the new error', async () => {
    const view = renderWithStore(at(fail));
    await press();
    view.rerender(at({ isLoading: true, isFetching: true }));
    view.rerender(at({ isLoading: false, error: 'still down' }));
    expect(screen.getByRole('alert')).toHaveFocus();
  });

  test('a button that is still there while it asks keeps focus until the answer', async () => {
    const view = renderWithStore(at(fail));
    await press();
    view.rerender(at({ ...fail, isFetching: true }));
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    view.rerender(at({ isLoading: false, data: 'H.R. 1' }));
    expect(screen.getByRole('heading', { level: 1, name: 'H.R. 1' })).toHaveFocus();
  });

  test('a record that arrives without being asked for takes no focus', () => {
    const view = renderWithStore(at({ isLoading: true }));
    view.rerender(at({ isLoading: false, data: 'H.R. 1' }));
    expect(document.body).toHaveFocus();
  });
});

test('"Read it" keeps focus while it loads again', async () => {
  const m = { bandLabel: 'b', heading: 'h', sentence: '', site: 'https://x', glance: [], parts: [], linked: [], moreLinks: [], apiPath: 'committee-report/119/hrpt/1' };
  const report = (text: object) => set(committeeHooks.useReport, { q: { isLoading: false }, m, covers: [], text: { refetch: retry, ...text }, readLinks: [{ label: 'PDF', url: 'https://x/a.pdf' }] });
  report({ isLoading: false, error: new Error('boom') });
  const view = renderWithStore(<ReportView congress={119} type="hrpt" number={1} />);
  await press();
  report({ isLoading: true });
  view.rerender(<ReportView congress={119} type="hrpt" number={1} />);
  const held = focused();
  report({ isLoading: false });
  view.rerender(<ReportView congress={119} type="hrpt" number={1} />);
  expect(focused()).toBe(held);
  expect(held).toHaveTextContent('Read itPDF');
});

test("a hearing's witnesses keep focus", async () => {
  const m = { bandLabel: 'b', heading: 'h', sentence: '', glance: [], linked: [], moreLinks: [], readLinks: [], witnesses: [] as object[], apiPath: 'hearing/119/house/1' };
  set(committeeHooks.useHearing, { q: { isLoading: false }, m, witnessesFailed: { error: new Error('boom'), retry } });
  const view = renderWithStore(<HearingView congress={119} chamber="house" jacket={1} />);
  await press();
  set(committeeHooks.useHearing, { q: { isLoading: false }, m: { ...m, witnesses: [{ name: 'Jane Roe', role: 'Expert' }] } });
  view.rerender(<HearingView congress={119} chamber="house" jacket={1} />);
  expect(focused()).toHaveTextContent('WitnessesJane Roe');
});
