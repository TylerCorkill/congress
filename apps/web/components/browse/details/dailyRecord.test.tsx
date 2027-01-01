import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { RecordView } from './record';

let stub: FetchStub;
afterEach(() => stub?.restore());

const Q = '/api/cg/daily-congressional-record/172/188';
const many = (name: string, from: string, n: number) => ({
  name,
  sectionArticles: Array.from({ length: n }, (_, i) => ({ title: i ? `${name} item ${i + 1}` : `Consideration of H.R. 1 by the ${name}`, startPage: `${from}${i + 1}`, text: [{ type: 'PDF', url: `https://x.gov/${from}${i}.pdf` }] })),
});
const issue = {
  issue: {
    issueDate: '2026-12-10',
    congress: 119,
    sessionNumber: 2,
    fullIssue: {
      articles: { count: 244 },
      entireIssue: [{ type: 'PDF', url: 'https://x.gov/full.pdf' }],
      sections: [{ name: 'Senate Section', startPage: 'S1', endPage: 'S240', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] }],
    },
  },
};
const list = [many('Senate Section', 'S', 200), many('House Section', 'H', 44)];

const render = (body: unknown = issue, articles: unknown = { articles: list }, status = 200) => {
  stub = stubFetch({ [Q]: { body }, [`${Q}/articles`]: { status, body: articles }, '/api/cg/daily-congressional-record/172/189': { body: issue } });
  renderWithStore(<RecordView volume={172} issue={188} />);
};
const rows = () => within(screen.getByRole('list', { name: 'Articles' })).getAllByRole('listitem');
const h1 = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });

describe('the Daily Record issue page', () => {
  test('the band, tiles, full issue and files, with 24 articles until all are asked for', async () => {
    const user = userEvent.setup();
    render();
    expect(await h1(/December 10, 2026/)).toBeInTheDocument();
    expect(screen.getByText('Congressional Record, Volume 172, No. 188')).toBeInTheDocument();
    expect(screen.getByText('244 articles, 119th Congress, second session')).toBeInTheDocument();
    expect(screen.getByText('Senate pages')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the full issue, PDF' })).toHaveAttribute('href', 'https://x.gov/full.pdf');
    expect(screen.getByRole('link', { name: 'Previous issue' })).toHaveAttribute('href', '/daily-congressional-record/172/187');
    expect(await screen.findByRole('link', { name: 'Next issue' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PDF, Senate' })).toHaveAttribute('href', 'https://x.gov/s.pdf');
    expect(await screen.findByText('Showing 24 of 244 articles')).toHaveAttribute('role', 'status');
    expect(rows()).toHaveLength(24);
    expect(within(rows()[0]!).getByRole('link', { name: 'H.R. 1' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(within(rows()[0]!).getByRole('link', { name: 'PDF, Consideration of H.R. 1 by the Senate Section' })).toHaveAttribute('href', 'https://x.gov/S0.pdf');
    await user.click(screen.getByRole('button', { name: 'Show all 244' }));
    expect(rows()).toHaveLength(244);
    expect(rows()[24]).toHaveFocus();
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
    await user.click(screen.getByRole('radio', { name: 'House' }));
    expect(screen.getByText('44 matches', { exact: false })).toHaveAttribute('role', 'status');
    expect(rows()).toHaveLength(24);
    await user.type(screen.getByRole('searchbox', { name: 'Search titles' }), 'zebra');
    expect(screen.getByText('Nothing matches. Try a shorter word.')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('list', { name: 'Articles' })).toBeNull();
  });

  test('one part with articles has no Section choice; more than was read is said', async () => {
    render(issue, { articles: [many('Senate Section', 'S', 250)], pagination: { next: 'more' } });
    expect(await screen.findByText('Showing the first 2,000')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  test('an issue with no articles has no search, choice or "Show all"', async () => {
    render({ issue: { issueDate: '2026-12-10' } }, { articles: [] });
    expect(await screen.findByText('No articles have been published for this issue.')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Files' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Open the full issue, PDF' })).toBeNull();
  });

  test('when the articles fail, the rest of the page stays and they can be tried again', async () => {
    const user = userEvent.setup();
    render(issue, { error: 'Upstream is down' }, 500);
    expect(await screen.findByRole('alert')).toHaveTextContent('Upstream is down');
    expect(screen.getByText('Senate pages')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the full issue, PDF' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Files' })).toBeInTheDocument();
    const calls = stub.callsTo(`${Q}/articles`).length;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(stub.callsTo(`${Q}/articles`).length).toBeGreaterThan(calls);
  });

  test('loading and not found are headed by the issue', async () => {
    stub = stubFetch({ [Q]: { status: 404, body: { error: 'none' } }, [`${Q}/articles`]: { status: 404, body: { error: 'none' } }, '/api/cg/daily-congressional-record/172/189': { status: 404, body: {} } });
    renderWithStore(<RecordView volume={172} issue={188} />);
    expect(await h1('Volume 172, No. 188')).toBeInTheDocument();
  });
});
