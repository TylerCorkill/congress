import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/render';
import { stubFetch, type FetchStub, type StubReply } from '@congress/test-utils/fetchStub';
import { actionsEnvelope, billEnvelope, billListItem, billsEnvelope } from '@congress/test-utils/fixtures/bills';
import { fingerprint } from '@congress/test-utils/fixtures/fingerprint';
import { houseVoteEnvelope, houseVoteListItem, houseVoteMembersEnvelope, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { memberEnvelope, memberListItem, membersEnvelope, sponsoredEnvelope, sponsoredItem } from '@congress/test-utils/fixtures/members';
import { rollCall, senateVoteList, senateVoteListEmpty } from '@congress/test-utils/fixtures/senate';
import { congressApi } from '@congress/api/generated';
import { currentCongress, ordinal } from '@congress/core/format';
import { parseBillsParams, parseMembersParams, parseVotesParams } from '@congress/core/routeParams';
import type { SearchParams } from '@congress/core/params';
import { BillView } from './views/BillView';
import { BillsView } from './views/BillsView';
import { MemberView } from './views/MemberView';
import { MembersView } from './views/MembersView';
import { SearchView } from './views/SearchView';
import { SenateVoteView } from './views/SenateVoteView';
import { VotesView } from './views/VotesView';
import { HouseVoteView } from './browse/details/votes';
import { FingerprintView } from './fingerprint/FingerprintView';

// A control that takes itself away (a filter's chip, "Clear", a pager, "Try again") leaves the
// keyboard on something that stays, not on <body>. The lists and record pages of their own;
// the /browse pages are in browse/details/focus.test.tsx.

let stub: FetchStub;
afterEach(() => stub?.restore());

const C = currentCongress();
const before = `See the ${ordinal(C - 1)} Congress`;
const down: StubReply = { status: 500, body: { error: 'Upstream is down' } };
const failOnce = (then: StubReply) => {
  let failed = false;
  return () => {
    if (failed) return then;
    failed = true;
    return down;
  };
};
const focused = () => {
  expect(document.activeElement).not.toBe(document.body);
  return document.activeElement as HTMLElement;
};
const tryAgain = async () => userEvent.click((await screen.findAllByRole('button', { name: 'Try again' }))[0]!);
const gone = () => waitFor(() => expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull());
// jsdom doesn't follow links: press one, then give the view the address it would have got
const press = (el: HTMLElement) => {
  el.focus();
  el.addEventListener('click', (e) => e.preventDefault(), { once: true });
  fireEvent.click(el);
};
const main = (children: ReactNode) => <main>{children}</main>;

describe('Bills', () => {
  const bills = () =>
    stubFetch({
      're:^/api/cg/bill': { body: billsEnvelope([billListItem()], { pagination: { count: 100 } }) },
    });

  test('a chip, "Clear" and the pager leave focus on the count', async () => {
    stub = bills();
    const view = renderWithStore(<BillsView {...parseBillsParams({ type: 'hr' })} />);
    await screen.findAllByTestId('bill-row');
    press(screen.getByRole('link', { name: /^Remove filter/ }));
    view.rerender(<BillsView {...parseBillsParams({})} />);
    await screen.findAllByTestId('bill-row');
    expect(focused()).toHaveAttribute('role', 'status');

    view.rerender(<BillsView {...parseBillsParams({ type: 'hr' })} />);
    await screen.findAllByTestId('bill-row');
    focused().blur();
    press(screen.getByRole('link', { name: 'Clear' }));
    view.rerender(<BillsView {...parseBillsParams({})} />);
    await screen.findAllByTestId('bill-row');
    expect(focused()).toHaveAttribute('role', 'status');

    view.rerender(<BillsView {...parseBillsParams({ offset: '20' })} />);
    await screen.findAllByTestId('bill-row');
    screen.getByRole('link', { name: /Previous/ }).focus();
    view.rerender(<BillsView {...parseBillsParams({})} />);
    await screen.findAllByTestId('bill-row');
    expect(focused()).toHaveAttribute('role', 'status');
  });

  test('the link to the Congress before leaves focus on the count', async () => {
    stub = stubFetch({ 're:^/api/cg/bill': { body: billsEnvelope([], { pagination: { count: 0 } }) } });
    const view = renderWithStore(<BillsView {...parseBillsParams({})} />);
    press(await screen.findByRole('link', { name: before }));
    view.rerender(<BillsView {...parseBillsParams({ congress: String(C - 1) })} />);
    await screen.findByText('No bills match these filters.');
    // that Congress has nothing either: the focused line says so, where it can be seen
    expect(focused()).toHaveAttribute('role', 'status');
    expect(focused()).toHaveTextContent('No bills match these filters.');
  });
});

describe('Members', () => {
  const list = membersEnvelope([memberListItem()]);

  test('"Try again" lands on the page title, or on the new error', async () => {
    let calls = 0;
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: () => (++calls < 3 ? down : { body: list }) });
    renderWithStore(main(<MembersView {...parseMembersParams({})} />));
    await tryAgain();
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(() => expect(focused()).toHaveAttribute('role', 'alert'));
    await tryAgain();
    await gone();
    await waitFor(() => expect(focused()).toHaveTextContent('Members'));
  });

  test('a chip and "Clear" leave focus on the count', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: list } });
    const view = renderWithStore(<MembersView {...parseMembersParams({ party: 'D' })} />);
    press(await screen.findByRole('link', { name: /^Remove filter/ }));
    view.rerender(<MembersView {...parseMembersParams({})} />);
    expect(focused()).toHaveAttribute('role', 'status');
    view.rerender(<MembersView {...parseMembersParams({ party: 'D' })} />);
    focused().blur();
    press(screen.getByRole('link', { name: 'Clear' }));
    view.rerender(<MembersView {...parseMembersParams({})} />);
    expect(focused()).toHaveAttribute('role', 'status');
  });
});

describe('Member', () => {
  const M = '/api/cg/member/W000779';
  const props = { id: 'W000779', tab: 'sponsored' as const, offset: 0, fp: 0 };
  const sponsored = { body: sponsoredEnvelope([sponsoredItem()]) };

  test('"Try again" for the member lands on their name', async () => {
    stub = stubFetch({ [M]: failOnce({ body: memberEnvelope() }), [`${M}/sponsored-legislation`]: sponsored });
    renderWithStore(main(<MemberView {...props} />));
    await tryAgain();
    await screen.findByRole('heading', { level: 1 });
    await waitFor(() => expect(focused()).toHaveTextContent('Ron Wyden'));
  });

  test('"Try again" for their bills keeps focus beside the list', async () => {
    stub = stubFetch({ [M]: { body: memberEnvelope() }, [`${M}/sponsored-legislation`]: failOnce(sponsored) });
    renderWithStore(<MemberView {...props} />);
    await screen.findByText('These bills can’t be shown');
    await tryAgain();
    await screen.findAllByTestId('bill-row');
    expect(focused()).toContainElement(screen.getAllByTestId('bill-row')[0]!);
  });
});

describe('a roll call', () => {
  test('House: "Try again" lands on the title', async () => {
    stub = stubFetch({
      're:/members$': { body: houseVoteMembersEnvelope() },
      're:^/api/cg/house-vote/': failOnce({ body: houseVoteEnvelope() }),
    });
    renderWithStore(main(<HouseVoteView congress={119} session={1} roll={5} />));
    await tryAgain();
    await screen.findByRole('heading', { name: 'How each member voted' });
    await waitFor(() => expect(focused().tagName).toBe('H1'));
  });

  test('Senate: "Try again" lands on the title', async () => {
    stub = stubFetch({ 're:^/api/vote/senate/': failOnce({ body: rollCall() }), 're:^/api/votes/senate/': { body: senateVoteList() }, 're:^/api/cg/member': { body: membersEnvelope([]) } });
    renderWithStore(main(<SenateVoteView congress={119} session={1} roll={5} />));
    await tryAgain();
    await screen.findByRole('heading', { name: 'How each member voted' });
    await waitFor(() => expect(focused().tagName).toBe('H1'));
  });
});

describe('a bill', () => {
  const B = '/api/cg/bill/119/hr/1';
  const props = { congress: 119, type: 'hr' as const, number: 1 };

  test('"Try again" keeps focus on the section that asked, or what is left of it', async () => {
    let failing = true;
    const unless = (body: unknown) => () => (failing ? down : { body });
    stub = stubFetch({
      [B]: { body: billEnvelope() },
      [`${B}/actions`]: unless(actionsEnvelope([])),
      [`${B}/summaries`]: unless({ summaries: [{ actionDate: '2025-01-03', text: '<p>It does a thing.</p>' }] }),
      're:^/api/cg/bill/': { body: { pagination: { count: 0 } } },
    });
    renderWithStore(<BillView {...props} />);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(3));
    const press = (i: number) => userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[i]!);
    // "What it would do", "The vote", "How it got here", each still failing
    for (const [i, words] of ['What it would do', 'The vote', 'How it got here'].entries()) {
      await press(i);
      await waitFor(() => expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(3));
      expect(focused()).toHaveTextContent(words);
    }
    // the actions arrive with no vote among them, so "The vote" and its button are gone
    failing = false;
    await press(1);
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1));
    expect(focused()).toHaveAttribute('id', 'bill-votes');
    // the actions alone were read again: "What it would do" is asked for by its own button
    await press(0);
    await gone();
    expect(focused()).toHaveTextContent('It does a thing.');
  });
});

describe('Votes', () => {
  // as the page does it: the key is left out, so a change of address keeps the view
  const votes = (q: SearchParams) => {
    const { chamber, congress, session, result, sort, offset } = parseVotesParams(q);
    return <VotesView chamber={chamber} congress={congress} session={session} result={result} sort={sort} offset={offset} />;
  };
  const routes = () =>
    stubFetch({
      're:^/api/cg/house-vote/\\d+/\\d$': { body: houseVotesEnvelope([houseVoteListItem()]) },
      're:^/api/cg/house-vote/': { body: houseVoteEnvelope() },
      're:^/api/votes/senate/': { body: senateVoteList() },
    });

  test('asking for every House tally leaves focus on the chart', async () => {
    stub = stubFetch({
      're:^/api/cg/house-vote/\\d+/\\d$': { body: houseVotesEnvelope(Array.from({ length: 80 }, (_, i) => houseVoteListItem({ rollCallNumber: i + 1 }))) },
      're:^/api/cg/house-vote/': { body: houseVoteEnvelope() },
      're:^/api/votes/senate/': { body: senateVoteList() },
    });
    renderWithStore(votes({}));
    await userEvent.click(await screen.findByRole('button', { name: 'Load every House tally' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Load every House tally' })).toBeNull());
    expect(focused()).toContainElement(screen.getByRole('img', { name: /roll calls by date/ }));
  });

  test('"Clear filters" leaves focus on the count', async () => {
    stub = routes();
    const view = renderWithStore(votes({ result: 'passed' }));
    press(await screen.findByRole('link', { name: 'Clear filters' }));
    view.rerender(votes({}));
    expect(focused()).toHaveAttribute('role', 'status');
  });

  test('the pager leaves focus on the count', async () => {
    stub = routes();
    const view = renderWithStore(votes({ offset: '50' }));
    (await screen.findByRole('link', { name: /Previous/ })).focus();
    view.rerender(votes({}));
    expect(focused()).toHaveAttribute('role', 'status');
  });

  test('the link to the Congress before leaves focus on the count', async () => {
    stub = stubFetch({ 're:^/api/cg/house-vote/': { body: houseVotesEnvelope([]) }, 're:^/api/votes/senate/': { body: senateVoteListEmpty() } });
    const view = renderWithStore(votes({}));
    press(await screen.findByRole('link', { name: before }));
    view.rerender(votes({ congress: String(C - 1) }));
    expect(focused()).toHaveAttribute('role', 'status');
    // that Congress has nothing either: the focused line says so, where it can be seen
    await waitFor(() => expect(focused()).toHaveTextContent('No roll calls match.'));
  });
});

describe('Search', () => {
  test('the way back to the Congress before keeps focus on the member matches', async () => {
    stub = stubFetch({ 're:^/api/cg/member/congress/': { body: membersEnvelope([]) } });
    const view = renderWithStore(<SearchView q="wyden" congress={C} />);
    press(await screen.findByRole('link', { name: before }));
    view.rerender(<SearchView q="wyden" congress={C - 1} />);
    await screen.findByRole('heading', { name: /Members/ });
    expect(focused()).toHaveTextContent('Members of the');
  });
});

describe('a record kept through a failed refresh', () => {
  test('"Try again" in its notice keeps the focus under the title', async () => {
    let calls = 0;
    const M = '/api/cg/member/W000779';
    stub = stubFetch({
      [M]: () => (++calls === 2 ? down : { body: memberEnvelope() }),
      [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem()]) },
    });
    const view = renderWithStore(<MemberView id="W000779" tab="sponsored" offset={0} fp={0} />);
    await screen.findAllByTestId('bill-row');
    void view.store.dispatch(congressApi.endpoints.getMemberByBioguideId.initiate({ bioguideId: 'W000779' }, { forceRefetch: true }));
    await screen.findByText('Couldn’t refresh');
    await tryAgain();
    await gone();
    focused();
  });
});

describe('the fingerprint', () => {
  const props = (congress: number) => ({ congress, scope: { party: '' as const, state: '', chamber: '' as const }, area: '', offset: 0 });

  test('"Try again" and "Rebuild" land on the page title', async () => {
    stub = stubFetch({ '/api/fingerprint/701': failOnce({ body: fingerprint({ congress: 701 }) }) });
    renderWithStore(main(<FingerprintView {...props(701)} />));
    await tryAgain();
    await screen.findByRole('region', { name: 'Totals' });
    await waitFor(() => expect(focused().tagName).toBe('H1'));
    focused().blur();
    await userEvent.click(screen.getByRole('button', { name: 'Rebuild' }));
    await waitFor(() => expect(stub.callsTo('/api/fingerprint/701')).toHaveLength(3));
    await screen.findByRole('region', { name: 'Totals' });
    await waitFor(() => expect(focused().tagName).toBe('H1'));
  });
});
