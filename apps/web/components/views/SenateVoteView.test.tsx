import { afterEach, describe, expect, test } from '@jest/globals';
import { renderWithStore, screen, waitFor } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { rollCall, senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { memberListItem, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { SenateVoteView } from './SenateVoteView';

let stub: FetchStub;
afterEach(() => stub?.restore());

const props = { congress: 119, session: 1, roll: 372 };

describe('SenateVoteView', () => {
  test('shows the vote: header, totals, seats, parties, members and source', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/372': { body: rollCall() },
      '/api/votes/senate/119/1': { body: senateVoteList() },
      '/api/cg/member/congress/119': { body: membersEnvelope([memberListItem()]) },
    });
    const release = stub.hold();
    renderWithStore(<SenateVoteView {...props} />);
    expect(screen.getByText('Loading Senate roll call 372…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'On the Nomination' })).toBeInTheDocument();
    expect(screen.getByText(/Senate record vote 372 · /)).toBeInTheDocument();
    expect(screen.getByText('Nomination Confirmed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open on senate.gov' })).toBeInTheDocument();
    expect(screen.getByText(/Majority required: 1\/2/)).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Votes by party' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /5 seats/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous roll call, vote 371' })).toHaveAttribute('href', '/vote/senate/119/1/371');
    expect(screen.queryByRole('link', { name: 'Next roll call, vote 373' })).toBeNull();
    expect(screen.getByText('senate.gov roll-call XML · /api/vote/senate/119/1/372')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    // senators link to their pages once matched to the member list
    await waitFor(() => expect(screen.getByRole('link', { name: 'Wyden' })).toHaveAttribute('href', '/member/W000779'));
  }, 10_000);

  test('a measure that is not a bill, amendment or nomination is plain text', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/371': { body: rollCall({ roll: 371, question: 'On Passage' }) },
      '/api/votes/senate/119/1': { body: senateVoteList({ votes: [senateVoteListItem({ roll: 371, issue: 'Quorum call', title: 'Live quorum' })] }) },
    });
    renderWithStore(<SenateVoteView {...props} roll={371} />, { config: { demoKey: true } });
    expect(await screen.findByText(/Quorum call · Live quorum/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Quorum call · Live quorum' })).toBeNull();
  });

  test('the measure from the vote menu links when it is a bill', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/371': { body: rollCall({ roll: 371, question: 'On Passage', document: '', documentTitle: '', majority: '' }) },
      '/api/votes/senate/119/1': { body: senateVoteList({ votes: [senateVoteListItem({ roll: 371, issue: 'H.R. 1', title: 'One Big Beautiful Bill Act' }), senateVoteListItem({ roll: 372 })] }) },
    });
    renderWithStore(<SenateVoteView {...props} roll={371} />, { config: { demoKey: true } });
    expect(await screen.findByRole('link', { name: 'H.R. 1 · One Big Beautiful Bill Act' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(screen.getByText(/link to their member pages with an API key/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next roll call, vote 372' })).toBeInTheDocument();
    expect(screen.queryByText(/Majority required/)).toBeNull();
  });

  test('without a menu entry it falls back to the document or the description', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/372': { body: rollCall({ question: '', majority: '' }) },
      '/api/votes/senate/119/1': { status: 500, body: { error: 'no menu' } },
    });
    const { unmount } = renderWithStore(<SenateVoteView {...props} />, { config: { demoKey: true } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Roll call 372' })).toBeInTheDocument();
    expect(screen.getByText(/PN 100/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Next roll call, vote 373' })).toBeInTheDocument();
    unmount();

    stub.restore();
    stub = stubFetch({
      '/api/vote/senate/119/1/372': { body: rollCall({ document: '', documentTitle: '', description: 'A description', date: 'August 10, 2021,  12:00 PM', result: '' }) },
      '/api/votes/senate/119/1': { status: 500, body: { error: 'no menu' } },
    });
    renderWithStore(<SenateVoteView {...props} />, { config: { demoKey: true } });
    expect(await screen.findByText(/A description/)).toBeInTheDocument();
    expect(screen.getByText(/Senate record vote 372 · August 10, 2021/)).toBeInTheDocument();
  });

  test('a first roll call has no previous link', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/1': { body: rollCall({ roll: 1 }) }, '/api/votes/senate/119/1': { body: senateVoteList() } });
    renderWithStore(<SenateVoteView {...props} roll={1} />, { config: { demoKey: true } });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('link', { name: /Previous roll call/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Next roll call, vote 2' })).toBeInTheDocument();
  });

  test('a failed load shows the error under the breadcrumbs', async () => {
    stub = stubFetch({ '/api/vote/senate/119/1/372': { status: 404, body: { error: 'Roll call not found' } }, '/api/votes/senate/119/1': { body: senateVoteList() } });
    renderWithStore(<SenateVoteView {...props} />, { config: { demoKey: true } });
    expect(await screen.findByText(/not found|404/i)).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  });
});
