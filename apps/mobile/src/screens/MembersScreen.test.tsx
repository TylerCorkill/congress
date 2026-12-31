import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { currentCongress } from '@congress/core/format';
import { parseMembersParams } from '@congress/core/routeParams';
import { MembersScreen } from './MembersScreen';

const C = currentCongress();

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const bioguideInput = () => screen.container.queryAll((i) => i.props.placeholder === 'e.g. P000197')[0]!;
const all = [memberListItem(), memberListItemHouse(), memberListItemSparse()];
const params = (sp: Record<string, string> = {}) => parseMembersParams(sp);
const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);

describe('MembersScreen', () => {
  test('loading, then current members; rows link to the member', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { delay: 30, body: membersEnvelope(all) } });
    const release = stub.hold();
    const { navigator } = await renderWithStore(<MembersScreen params={params()} />);
    expect(screen.getByText('Loading members…')).toBeTruthy();
    release();
    const rows = await screen.findAllByTestId('member-row');
    expect(rows).toHaveLength(1);
    expect(screen.getByText('1 members')).toBeTruthy();
    expect(screen.getByTestId('fingerprint-link')).toBeTruthy();
    await fireEvent.press(rows[0]);
    expect(navigator.push).toHaveBeenCalledWith('/member/W000779', undefined);
    await pressInAll(screen, fireEvent as never);
    await scrollAndRefresh(screen, act);
  });

  test('all members: former, House at-large and districts, sparse', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope([...all, memberListItemHouse({ bioguideId: 'B000001', name: 'Roe, Jane', district: undefined, terms: { item: [{ chamber: 'House of Representatives', startYear: 2021 }] } })]) } });
    await renderWithStore(<MembersScreen params={params({ current: 'all' })} />);
    expect((await screen.findAllByTestId('member-row')).length).toBe(4);
    expect(screen.getAllByText('Former member').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/At-large/).length).toBeGreaterThan(0);
    expect(screen.getByText(/District 19/)).toBeTruthy();
  });

  test('rows for members with no Bioguide ID or an unlisted or missing state still draw', async () => {
    stub = stubFetch({
      [`/api/cg/member/congress/${C}`]: {
        body: membersEnvelope([
          memberListItem({ bioguideId: undefined, name: 'Nobody, No', state: 'Atlantis' } as never),
          memberListItem({ bioguideId: 'Z000002', name: 'Stateless, Sam', state: undefined } as never),
        ]),
      },
    });
    await renderWithStore(<MembersScreen params={params({ current: 'all' })} />);
    expect(await screen.findByText(/Atlantis/)).toBeTruthy();
    expect(screen.getByText('Sam Stateless')).toBeTruthy();
    expect(screen.getByText('No Nobody')).toBeTruthy();
  });

  test('error and empty', async () => {
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { status: 500, body: { error: 'down' } } });
    await renderWithStore(<MembersScreen params={params()} />);
    await waitFor(() => expect(screen.queryByText('Loading members…')).toBeNull());
    expect(screen.queryByTestId('member-row')).toBeNull();
    expect(screen.queryByText('No members match these filters.')).toBeNull();
    stub.restore();
    stub = stubFetch({ [`/api/cg/member/congress/${C}`]: { body: membersEnvelope([]) } });
    await renderWithStore(<MembersScreen params={params()} />);
    expect(await screen.findByText('No members match these filters.')).toBeTruthy();
  });

  test('phone filter sheet: every control and the Bioguide ID box', async () => {
    stub = stubFetch({ '/api/cg/member/OR': { body: membersEnvelope(all) }, [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) } });
    const { navigator } = await renderWithStore(<MembersScreen params={params({ state: 'or', chamber: 'senate', party: 'd', current: 'all' })} />);
    await screen.findAllByTestId('member-row');
    expect(screen.getByText('Filters · 4')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filters-button'));
    await fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Rep.' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Former' }));
    expect(navigator.push).toHaveBeenCalledTimes(3);
    await fireEvent.changeText(bioguideInput(), 'p000197');
    await fireEvent(bioguideInput(), 'submitEditing');
    await fireEvent.press(screen.getByTestId('filters-button'));
    await fireEvent.press(screen.getByText('Go'));
    await fireEvent.press(screen.getByTestId('filters-button'));
    await tapAll(screen, fireEvent as never, { text: 'a000375' });
  });

  test('tablet: rail of filters, chips and a truncation note', async () => {
    wide();
    stub = stubFetch({ '/api/cg/member/OH': { body: membersEnvelope(all, { pagination: { count: 900 } }) }, [`/api/cg/member/congress/${C}`]: { body: membersEnvelope(all) } });
    await renderWithStore(<MembersScreen params={params({ state: 'OH', current: 'all' })} />);
    await screen.findAllByTestId('member-row');
    expect(screen.queryByTestId('filters-button')).toBeNull();
    await tapAll(screen, fireEvent as never);
  });
});
