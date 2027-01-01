import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Fragment } from 'react';
import { Text as RNText, View } from 'react-native';
import * as SafeArea from 'react-native-safe-area-context';
import { act, renderWithStore, screen } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { parseBillsParams, parseMembersParams, parseVotesParams } from '@congress/core/routeParams';
import { colors } from '@congress/ui/tokens';
import { measureTop } from './insets';
import { NotFound, RouteStub } from './RouteStub';
import { BillsScreen } from './screens/BillsScreen';
import { CollectionScreen, HubScreen } from './screens/browse/BrowseScreens';
import { ScreenScroll, Sheet } from './screens/kit';
import { MembersScreen } from './screens/MembersScreen';
import { VotesScreen } from './screens/VotesScreen';

// Landscape: the Dynamic Island on the left, Android's navigation bar on the right.
const sides = { paddingLeft: 59, paddingRight: 48 };

let stub: FetchStub;
beforeEach(() => {
  stub = stubFetch({});
  stub.hold();
  jest.spyOn(SafeArea, 'useSafeAreaInsets').mockReturnValue({ top: 0, bottom: 21, left: 59, right: 48 });
});
afterEach(() => {
  stub.restore();
  jest.restoreAllMocks();
});

type Node = { props: Record<string, unknown> };
const root = (view: { toJSON: () => unknown }) => view.toJSON() as Node;

describe('side insets', () => {
  test.each([
    ['Bills', <BillsScreen key="b" params={parseBillsParams({})} />],
    ['Members', <MembersScreen key="m" params={parseMembersParams({})} />],
    ['Votes', <Fragment key="v"><VotesScreen {...parseVotesParams({})} /></Fragment>],
    ['the hub', <HubScreen key="h" />],
    ['a collection', <CollectionScreen key="c" colKey="nominations" params={{}} />],
    ['a route stub', <RouteStub key="s" title="S" issue="#29" parsed={{}} />],
    ['Not found', <NotFound key="n" />],
    ['a plain ScreenScroll', <ScreenScroll key="p" title="P">{null}</ScreenScroll>],
  ])('%s keeps clear of them', async (_name, el) => {
    const view = await renderWithStore(el);
    expect(root(view)).toHaveStyle(sides);
    await act(async () => view.unmount());
  });

  test('under a band the screen is edge to edge, and the band and content are inset', async () => {
    const view = await renderWithStore(
      <ScreenScroll title="B" band={<View testID="hero" />}>
        <RNText>content</RNText>
      </ScreenScroll>,
    );
    expect(root(view)).not.toHaveStyle(sides);
    expect(screen.getByTestId('band-inset')).toHaveStyle({ ...sides, backgroundColor: colors.light.band });
    expect(screen.getByTestId('content-inset')).toHaveStyle(sides);
  });

  test('the filter sheet keeps clear of them', async () => {
    await renderWithStore(
      <Sheet open onClose={() => {}} title="Filters">
        {null}
      </Sheet>,
    );
    expect(screen.getByRole('header', { name: 'Filters' }).parent!.parent).toHaveStyle(sides);
  });
});

test('measureTop gives how far down the window a mounted view starts', () => {
  const set = jest.fn();
  measureTop(null, set);
  expect(set).not.toHaveBeenCalled();
  measureTop({ measureInWindow: (done) => done(0, 108) }, set);
  expect(set).toHaveBeenCalledWith(108);
});
