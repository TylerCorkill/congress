import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderWithStore, screen, within } from '@congress/test-utils/render';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { NominationView, TreatyView } from './senate';

let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 31, 12)));
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const text = (el: HTMLElement) => el.textContent!.replaceAll('\u00a0', ' ');
const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);

const N = '/api/cg/nomination/119/1272-16';
const confirmed = { actionDate: '2026-12-10', text: 'Confirmed by the Senate by Yea-Nay Vote. 51 - 46. Record Vote Number: 301.' };
const nomination = (over: object = {}) => ({
  nomination: {
    citation: 'PN1272-16',
    description: 'Zachary Paul West, of Oklahoma, to be United States District Judge for the Eastern District of Oklahoma, vice Ronald A. White, retired.',
    receivedDate: '2026-09-14',
    latestAction: confirmed,
    nominationType: { isCivilian: true },
    isPrivileged: true,
    nominees: [{ ordinal: 1, positionTitle: 'United States District Judge', organization: 'The Judiciary', nomineeCount: 1 }],
    actions: { count: 1 },
    committees: { count: 1 },
    ...over,
  },
});
const nomRoutes = (over: object = {}): Parameters<typeof stubFetch>[0] => ({
  [N]: { body: nomination(over) },
  [`${N}/actions`]: { body: { actions: [confirmed] } },
  [`${N}/committees`]: { body: { committees: [{ name: 'Committee on the Judiciary', url: 'https://api.congress.gov/v3/committee/senate/ssju00' }] } },
  [`${N}/hearings`]: { body: { hearings: [{ citation: 'S. Hrg. 1', date: '2026-10-01' }] } },
  [`${N}/1`]: { body: { nominees: [{ firstName: 'Zachary', middleName: 'Paul', lastName: 'West', state: 'OK' }] } },
  '/api/vote/senate/119/2/301': { body: rollCall() },
});

function nom(routes = nomRoutes(), config?: { demoKey: boolean }) {
  stub = stubFetch(routes);
  return renderWithStore(<NominationView congress={119} id="1272-16" />, { config });
}

describe('NominationView', () => {
  test('PN1272-16: the band, the sections and frames in order, the vote link', async () => {
    nom();
    expect(await screen.findByRole('heading', { level: 1, name: 'Zachary Paul West' })).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: 'Senate vote 301' });
    expect(link).toHaveAttribute('href', '/vote/senate/119/2/301');
    expect(text(document.body)).toContain('Confirmed 51 to 46 on December 10.');
    await screen.findByText('Zachary Paul West', { selector: 'span' });
    expect(headings()).toEqual(['Progress', 'The position', 'Nominees', 'The vote', 'What the Senate did', 'At a glance', 'Committees and hearings']);
    expect(screen.getByText('United States District Judge for the Eastern District of Oklahoma, replacing Ronald A. White, who retired.')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Nomination progress' })).toBeInTheDocument();
    expect(screen.getByText('Privileged')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Committee on the Judiciary' })[0]).toHaveAttribute('href', '/committee/senate/ssju00');
    expect(screen.getByRole('link', { name: 'All nominations' })).toHaveAttribute('href', '/browse/nominations');
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  test('loading: the page, then rows while the actions load', async () => {
    stub = stubFetch(nomRoutes());
    const release = stub.hold(`${N}/actions`);
    renderWithStore(<NominationView congress={119} id="1272-16" />);
    expect(screen.getByText('Loading the nomination…')).toBeInTheDocument();
    expect(await screen.findByText('Loading what the senate did')).toBeInTheDocument();
    expect(screen.getByText('Loading progress')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('link', { name: 'Senate vote 301' })).toBeInTheDocument();
  });

  test('a failed nomination offers another try; a missing one says so', async () => {
    const user = userEvent.setup();
    nom({ [N]: { status: 500, body: { error: 'congress.gov is down' } } });
    expect(await screen.findByRole('alert')).toHaveTextContent('congress.gov is down');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(stub.callsTo(N).length).toBeGreaterThan(1);
    stub.restore();
    stub = stubFetch({ '/api/cg/nomination/119/9': { body: {} }, '/api/cg/nomination/119/9/hearings': { body: {} } });
    renderWithStore(<NominationView congress={119} id="9" />);
    expect(await screen.findByText('Nomination not found.')).toBeInTheDocument();
  });

  test('failed committees and hearings say so beside the rest, and try again', async () => {
    const boom = { status: 500, body: { error: 'congress.gov is down' } };
    stub = stubFetch({ ...nomRoutes(), [`${N}/committees`]: boom, [`${N}/hearings`]: boom });
    renderWithStore(<NominationView congress={119} id="1272-16" />);
    expect(await screen.findByRole('heading', { name: 'Committees' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hearings' })).toBeInTheDocument();
    expect(headings()).toContain('At a glance');
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(2);
    const before = stub.callsTo(`${N}/committees`).length;
    await userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    expect(stub.callsTo(`${N}/committees`).length).toBeGreaterThan(before);
  });

  test('a failed history says why and tries again', async () => {
    const user = userEvent.setup();
    nom({ ...nomRoutes(), [`${N}/actions`]: { status: 500, body: { error: 'no actions' } } });
    expect(await screen.findByRole('alert')).toHaveTextContent('no actions');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(stub.callsTo(`${N}/actions`).length).toBeGreaterThan(1);
  });

  test('a bare record shows only what it has', async () => {
    nom({ [N]: { body: { nomination: { number: 1272 } } }, [`${N}/hearings`]: { body: {} } });
    expect(await screen.findByRole('heading', { level: 1, name: 'PN1272-16' })).toBeInTheDocument();
    expect(headings()).toEqual(['Progress', 'At a glance']);
    expect(screen.queryByRole('link', { name: 'Senate vote 301' })).toBeNull();
  });

  test('with no key the Senate pages load, and unmatched text shows as written', async () => {
    const odd = { actionDate: '2026-12-10', text: 'Held at the desk for reasons of its own.' };
    nom({ ...nomRoutes({ latestAction: odd }), [`${N}/actions`]: { body: { actions: [odd] } } }, { demoKey: true });
    await screen.findByText(odd.text, { selector: 'p, span' });
    expect(screen.getAllByText(odd.text).length).toBeGreaterThan(0);
  });

  test('many people in several positions, with names that did not load', async () => {
    const user = userEvent.setup();
    const nominees = [
      { ordinal: 1, positionTitle: 'Second lieutenant', organization: 'Army', nomineeCount: 2 },
      { ordinal: 2, positionTitle: 'Captain', organization: 'Army' },
      { ordinal: 3, positionTitle: 'Major', organization: 'Army' },
    ];
    nom({
      ...nomRoutes({ nominees, description: undefined, actions: undefined, committees: undefined, latestAction: undefined }),
      [`${N}/1`]: { body: { nominees: [{ lastName: 'Adams', predecessorName: 'Bo' }, { lastName: 'Baker' }] } },
      [`${N}/2`]: { status: 500, body: { error: 'x' } },
      [`${N}/3`]: { body: { nominees: [] } },
      [`${N}/hearings`]: { body: {} },
    });
    expect(await screen.findByText('Adams')).toBeInTheDocument();
    expect(screen.getByText('Vice Bo')).toBeInTheDocument();
    expect(screen.getByText('Baker')).toBeInTheDocument();
    expect(screen.getByText('No names are listed.')).toBeInTheDocument();
    expect(screen.getByText('The names could not be loaded.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(stub.callsTo(`${N}/2`).length).toBeGreaterThan(1);
    expect(headings()).toEqual(['Progress', 'Nominees', 'At a glance']);
  });
});

describe('NominationView with a long list of names', () => {
  const many = (total: number, next = false) => ({
    ...nomRoutes({ nominees: [{ ordinal: 1, positionTitle: 'Captain', organization: 'Army' }] }),
    [`${N}/1`]: { body: { nominees: Array.from({ length: total }, (_, i) => ({ lastName: `Name ${i + 1}` })), ...(next ? { pagination: { next: 'more' } } : {}) } },
  });
  const names = () => screen.queryAllByText(/^Name \d+$/);

  test('draws the first 100, then all of them on request, with the count in both states', async () => {
    nom(many(150));
    expect(await screen.findByText('Showing 100 of 150 names')).toBeInTheDocument();
    expect(names()).toHaveLength(100);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show all 150' }));
    expect(screen.getByText('Showing 150 of 150 names')).toBeInTheDocument();
    expect(names()).toHaveLength(150);
    expect(screen.queryByRole('button', { name: /^Show / })).toBeNull();
    // the button is gone: focus moves to the first name it added
    expect(screen.getByText('Name 101').closest('li')).toHaveFocus();
  });

  test('100 names need no count and no button', async () => {
    nom(many(100));
    expect(await screen.findByText('Name 100')).toBeInTheDocument();
    expect(screen.queryByText(/^Showing /)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Show / })).toBeNull();
  });

  test('a list longer than what was read says so, and claims no more', async () => {
    // a page that always has another: 40 pages of 3 names
    nom(many(3, true));
    expect(await screen.findByText('Showing 100 of the first 120 names')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show the first 120' }));
    expect(screen.getByText('Showing 120 of the first 120 names')).toBeInTheDocument();
  });
});

const T = '/api/cg/treaty/119/2';
const record = (over: object = {}) => ({
  treaty: [
    {
      titles: [
        { titleType: 'Formal Title', title: 'The Convention between the two governments.' },
        { titleType: 'Short Title', title: 'Tax Convention with Croatia' },
      ],
      transmittedDate: '2026-09-14',
      topic: 'Taxation',
      countriesParties: [{ name: 'Croatia' }],
      actions: { count: 1 },
      parts: { urls: ['https://api.congress.gov/v3/treaty/119/2/A'] },
      indexTerms: [{ name: 'Taxation and tariffs' }, {}],
      resolutionText: `<p>${'Resolved. '.repeat(100)}</p>`,
      relatedDocs: [{ citation: 'S. Exec. Rept. 119-1', url: 'https://api.congress.gov/v3/committee-report/119/erpt/1' }],
      ...over,
    },
  ],
});
const referred = { actionDate: '2026-09-14', text: 'Received in the Senate and referred to the Committee on Foreign Relations.' };
const tRoutes = (over: object = {}): Parameters<typeof stubFetch>[0] => ({
  [T]: { body: record(over) },
  [`${T}/actions`]: { body: { actions: [referred] } },
  [`${T}/committees`]: { body: { treatyCommittees: [{ name: 'Committee on Foreign Relations' }] } },
});

describe('TreatyView', () => {
  test('failed committees say so, with another try', async () => {
    stub = stubFetch({ ...tRoutes(), [`${T}/committees`]: { status: 500, body: { error: 'congress.gov is down' } } });
    renderWithStore(<TreatyView congress={119} number={2} />);
    expect(await screen.findByRole('heading', { name: 'Committees' })).toBeInTheDocument();
    const before = stub.callsTo(`${T}/committees`).length;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(stub.callsTo(`${T}/committees`).length).toBeGreaterThan(before);
  });

  test('treaty 119-2: the parts, the sections and frames in order', async () => {
    const user = userEvent.setup();
    stub = stubFetch(tRoutes());
    renderWithStore(<TreatyView congress={119} number={2} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Tax Convention with Croatia' })).toBeInTheDocument();
    expect(await screen.findByText('Received in the Senate and sent to the Committee on Foreign Relations.')).toBeInTheDocument();
    expect(text(document.body)).toContain('Sent to the Senate on September 14.');
    expect(headings()).toEqual(['Progress', 'Formal title', 'Resolution of ratification', 'What the Senate did', 'Index terms', 'At a glance', 'Committees and documents']);
    const parts = screen.getByRole('navigation', { name: 'Treaty parts' });
    expect(within(parts).getByRole('link', { name: 'Whole document' })).toHaveAttribute('aria-current', 'page');
    expect(within(parts).getByRole('link', { name: 'Part A' })).toHaveAttribute('href', '/treaty/119/2/A');
    expect(screen.getByRole('link', { name: 'S. Exec. Rept. 119-1' })).toBeInTheDocument();
    expect(screen.getByText('Committee on Foreign Relations', { selector: 'li' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getByRole('button', { name: 'Show less' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All treaties' })).toBeInTheDocument();
  });

  test('a part, with nothing but a short resolution', async () => {
    stub = stubFetch({
      [`${T}/A`]: { body: record({ titles: undefined, resolutionText: '<p>Short.</p>', indexTerms: undefined, relatedDocs: undefined, actions: undefined }) },
      [T]: { body: record({ parts: undefined }) },
      [`${T}/committees`]: { body: {} },
    });
    renderWithStore(<TreatyView congress={119} number={2} suffix="A" />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Taxation' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Treaty parts' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    expect(headings()).toEqual(['Progress', 'Resolution of ratification', 'At a glance']);
  });

  test('loading, then an error with another try', async () => {
    stub = stubFetch({ [T]: { status: 500, body: { error: 'no treaty' } } });
    renderWithStore(<TreatyView congress={119} number={2} />);
    expect(screen.getByText('Loading the treaty…')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('no treaty');
  });

  test('a treaty that is not there says so', async () => {
    stub = stubFetch({ [T]: { body: {} }, [`${T}/committees`]: { body: {} } });
    renderWithStore(<TreatyView congress={119} number={2} />);
    expect(await screen.findByText('Treaty not found.')).toBeInTheDocument();
  });
});
