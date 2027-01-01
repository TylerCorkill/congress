import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderWithStore, screen, waitFor } from '@congress/test-utils/render';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { houseVoteMembers } from '@congress/test-utils/fixtures/houseVotes';
import { AmendmentView } from './bills';

let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 31, 12)));
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const text = () => document.body.textContent!.replaceAll('\u00a0', ' ');
const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);

const S = '/api/cg/amendment/119/samdt/2849';
const recorded = (rollNumber: number, chamber = 'Senate', congress = 119) => ({ recordedVotes: [{ chamber, congress, sessionNumber: 1, rollNumber }] });
const rejected = { actionDate: '2025-07-01', actionCode: '97000', text: 'Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 369.', ...recorded(369) };
const amendment = (over: object = {}) => ({
  amendment: {
    number: '2849',
    chamber: 'Senate',
    purpose: 'To strike a provision.',
    latestAction: { actionDate: '2025-07-01', text: rejected.text },
    submittedDate: '2025-06-30',
    amendedBill: { congress: 119, type: 'HR', number: '1' },
    actions: { count: 1 },
    ...over,
  },
});
const totals = () => rollCall();
type Routes = Parameters<typeof stubFetch>[0];
const routes = (over: object = {}, actions: object[] = [rejected], extra: Routes = {}): Routes => ({
  [S]: { body: amendment(over) },
  [`${S}/actions`]: { body: { actions } },
  '/api/vote/senate/119/1/369': { body: totals() },
  '/api/vote/senate/119/1/370': { body: totals() },
  ...extra,
});
function show(r = routes(), props = { congress: 119, type: 'samdt', number: '2849' }, config?: { demoKey: boolean }) {
  stub = stubFetch(r);
  return renderWithStore(<AmendmentView {...props} />, { config });
}

describe('AmendmentView', () => {
  test('S.Amdt. 2849: the band, the sections in order, the totals and the vote link', async () => {
    show();
    expect(await screen.findByRole('heading', { level: 1, name: 'Amendment to H.R. 1' })).toBeInTheDocument();
    expect((await screen.findAllByRole('link', { name: 'Senate vote 369' }))[0]).toHaveAttribute('href', '/vote/senate/119/1/369');
    expect(text()).toContain('The Senate rejected it 45 to 55 on July 1, 2025.');
    await screen.findByText('Yes');
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(headings()).toEqual(['What it would do', 'The vote', 'How it got here', 'At a glance']);
    expect(screen.getByRole('link', { name: 'The bill’s amendments' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(screen.queryByText(/motion to table/)).toBeNull();
  });

  test('a description under the purpose, cosponsors, amendments to it, text and another vote', async () => {
    const earlier = { actionDate: '2025-06-30', text: 'Motion to waive the Budget Act rejected by Yea-Nay Vote. 45 - 55. Record Vote Number: 370.', ...recorded(370) };
    show(
      routes({ description: 'Strikes the delay.', cosponsors: { count: 1 }, amendmentsToAmendment: { count: 2 }, textVersions: { count: 2 }, actions: { count: 2 } }, [rejected, earlier], {
        [`${S}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'C000001', fullName: 'Sen. Co [D-OR]', party: 'D', state: 'OR' }] } },
        [`${S}/amendments`]: { body: { amendments: [{ congress: 119, type: 'SAMDT', number: '2850', purpose: 'A change.', latestAction: { actionDate: '2025-07-01', text: 'Agreed to.' } }, { congress: 119, type: 'SAMDT', number: '2851' }] } },
        [`${S}/text`]: { body: { textVersions: [{ type: 'Submitted', date: '2025-06-30', formats: [{ type: 'PDF', url: 'https://www.congress.gov/a.pdf' }] }, {}] } },
      }),
    );
    expect(await screen.findByText('Strikes the delay.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Other recorded votes' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'S.Amdt. 2850' })).toHaveAttribute('href', '/amendment/119/samdt/2850');
    expect(screen.getByText('A change.')).toBeInTheDocument();
    expect(await screen.findByText('Sen. Co')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'PDF ↗' })).toBeInTheDocument();
    expect(screen.getByText('Text')).toBeInTheDocument();
    expect(headings()).toEqual(['What it would do', 'The vote', 'Other recorded votes', 'How it got here', 'Cosponsors', 'Amendments to this amendment', 'Text versions', 'At a glance']);
  });

  test('a tabled one says what was voted on', async () => {
    const tabled = { actionDate: '2025-07-01', text: 'Motion to table amendment SA 2849 agreed to in Senate by Yea-Nay Vote. 60 - 39. Record Vote Number: 369.', ...recorded(369) };
    show(routes({ latestAction: tabled }, [tabled]));
    expect(await screen.findByText(/The vote was on a motion to table it/)).toBeInTheDocument();
    expect(text()).not.toContain('rejected it');
  });

  test('a withdrawn one with no vote isn’t called rejected, and no purpose leaves the section out', async () => {
    const gone = { actionDate: '2025-07-01', text: 'Amendment SA 2849, under the authority of the order, was withdrawn.' };
    show(routes({ purpose: undefined, latestAction: gone }, [gone]));
    expect(await screen.findByText(/withdrawn/i, { selector: 'p, span' })).toBeInTheDocument();
    expect(text()).not.toContain('rejected');
    expect(headings()).toEqual(['How it got here', 'At a glance']);
  });

  test('no vote section comes and goes while the actions load', async () => {
    const voice = { actionDate: '2025-07-01', text: 'Amendment SA 2849 agreed to in Senate by Voice Vote.' };
    const r = routes({ latestAction: voice }, [voice]);
    stub = stubFetch(r);
    const release = stub.hold(`${S}/actions`);
    renderWithStore(<AmendmentView congress={119} type="samdt" number="2849" />);
    await screen.findByRole('heading', { level: 1, name: 'Amendment to H.R. 1' });
    expect(headings()).not.toContain('The vote');
    release();
    await screen.findByText('At a glance');
    expect(headings()).not.toContain('The vote');
  });

  test('an amendment to an amendment, and a treaty amendment', async () => {
    const voice = { actionDate: '2025-07-01', text: 'Amendment SA 2849 agreed to in Senate by Voice Vote.' };
    const view = show(routes({ amendedAmendment: { congress: 119, type: 'SAMDT', number: '2360' }, latestAction: voice }, [voice]));
    expect(await screen.findByRole('link', { name: 'S.Amdt. 2360' })).toHaveAttribute('href', '/amendment/119/samdt/2360');
    expect(text()).toContain('by voice vote');
    expect(headings()).not.toContain('The vote');
    view.unmount();
    stub.restore();
    show(routes({ amendedBill: undefined, amendedTreaty: { congress: 119, treatyNumber: 2 }, latestAction: voice }, [voice]));
    expect(await screen.findByRole('heading', { level: 1, name: 'Amendment to Treaty Doc. 119-2' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All amendments' })).toHaveAttribute('href', '/browse/amendments');
  });

  const H = '/api/cg/amendment/119/hamdt/5';
  const houseAgreed = (roll: number, congress: number) => ({ actionDate: '2025-07-01', text: `On agreeing to the Smith amendment (A001) Agreed to by recorded vote: 220 - 210 (Roll no. ${roll}).`, ...recorded(roll, 'House', congress) });
  const house = (a: object, extra: Routes = {}): Routes => ({
    [H]: { body: { amendment: { number: '5', chamber: 'House', description: 'An amendment to change it.', latestAction: a, actions: { count: 1 }, amendedBill: { congress: 119, type: 'HR', number: '1' } } } },
    [`${H}/actions`]: { body: { actions: [a] } },
    ...extra,
  });
  const hamdt = { congress: 119, type: 'hamdt', number: '5' };
  const members = '/api/cg/house-vote/119/1/12/members';

  test('a House vote has totals; with no key or a failure it is the link alone', async () => {
    const a = houseAgreed(12, 119);
    const view = show(house(a, { [members]: { body: { houseRollCallVoteMemberVotes: houseVoteMembers() } } }), hamdt);
    expect((await screen.findAllByRole('link', { name: 'House vote 12' }))[0]).toHaveAttribute('href', '/house-vote/119/1/12');
    expect(await screen.findByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('An amendment to change it.')).toBeInTheDocument();
    view.unmount();
    stub.restore();
    const demo = show(house(a), hamdt, { demoKey: true });
    await screen.findAllByRole('link', { name: 'House vote 12' });
    expect(screen.queryByText('Yes')).toBeNull();
    expect(stub.callsTo(members)).toHaveLength(0);
    demo.unmount();
    stub.restore();
    show(house(a, { [members]: { status: 500, body: { error: 'x' } } }), hamdt);
    await screen.findAllByRole('link', { name: 'House vote 12' });
    await screen.findByText('At a glance');
    expect(screen.queryByText('Yes')).toBeNull();
  });

  test('a House vote before the 115th Congress goes to the Clerk', async () => {
    const a = houseAgreed(12, 114);
    show(house(a), hamdt);
    expect(await screen.findByRole('link', { name: 'House vote 12 ↗' })).toHaveAttribute('href', 'https://clerk.house.gov/Votes/201512');
  });

  test('loading, then a failed history with another try', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes({}, [], { [`${S}/actions`]: { status: 500, body: { error: 'no actions' } } }));
    const release = stub.hold(`${S}/actions`);
    renderWithStore(<AmendmentView congress={119} type="samdt" number="2849" />);
    expect(screen.getByText('Loading the amendment…')).toBeInTheDocument();
    expect(await screen.findByText('Loading how it got here')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('alert')).toHaveTextContent('no actions');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(stub.callsTo(`${S}/actions`).length).toBeGreaterThan(1);
  });

  test('a failed record offers another try; a missing one says so', async () => {
    const view = show({ [S]: { status: 500, body: { error: 'down' } } });
    expect(await screen.findByRole('alert')).toHaveTextContent('down');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    view.unmount();
    stub.restore();
    show({ [S]: { body: {} } });
    expect(await screen.findByText('Amendment not found.')).toBeInTheDocument();
  });

  test('a roll call with no yes or no shows its link, and sparse lists show nothing', async () => {
    show(
      routes({ cosponsors: { count: 1 }, textVersions: { count: 1 } }, [rejected], {
        '/api/vote/senate/119/1/369': { body: { ...totals(), members: [] } },
        [`${S}/cosponsors`]: { body: {} },
        [`${S}/text`]: { body: {} },
      }),
    );
    await screen.findByRole('heading', { name: 'Text versions' });
    await screen.findAllByRole('link', { name: 'Senate vote 369' });
    await waitFor(() => expect(stub.callsTo('/api/vote/senate/119/1/369')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Loading the roll call…')).toBeNull());
    expect(screen.queryByText('Yes')).toBeNull();
  });
});
