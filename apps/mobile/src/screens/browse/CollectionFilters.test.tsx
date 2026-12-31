import { useState } from 'react';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Pressable, type ScaledSize } from 'react-native';
import { fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { currentCongress } from '@congress/core/format';
import { CollectionScreen } from './BrowseScreens';

// A collection's filters: the segmented sub-filter, the Congress picker and the header pieces that depend on the section.
jest.mock('@congress/core/sections', () => {
  const actual = jest.requireActual<typeof import('@congress/core/sections')>('@congress/core/sections');
  return { ...actual, sectionOfCollection: jest.fn(actual.sectionOfCollection) };
});
import { sectionOfCollection } from '@congress/core/sections';

const C = currentCongress();

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const committees = { committees: [{ systemCode: 'hswm00', chamber: 'House', name: 'Ways and Means' }], pagination: { count: 1 } };

describe('CollectionScreen filters', () => {
  test('the segmented chamber filter: "Both chambers" clears it, another choice sets it', async () => {
    wide();
    stub = stubFetch({ 're:^/api/cg/committee/': { body: committees } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="committees" params={{ chamber: 'house' }} />);
    await screen.findAllByTestId('collection-row');
    await fireEvent.press(screen.getByRole('radio', { name: 'Both chambers' }));
    const cleared = String(navigator.push.mock.calls.at(-1)?.[0]);
    expect(cleared).toMatch(/^\/browse\/committees/);
    expect(cleared).not.toContain('chamber=');
    await fireEvent.press(screen.getByRole('radio', { name: 'Senate' }));
    expect(String(navigator.push.mock.calls.at(-1)?.[0])).toContain('chamber=senate');
  });

  test('the Congress picker: another Congress goes into the address, the current one is left out of it', async () => {
    wide();
    stub = stubFetch({ 're:^/api/cg/amendment/': { body: { amendments: [{ congress: C - 1, type: 'HAMDT', number: '1' }], pagination: { count: 1 } } } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="amendments" params={{ congress: String(C - 1) }} />);
    await screen.findAllByTestId('collection-row');
    await fireEvent.press(screen.getByRole('combobox', { name: /Congress/ }));
    // the sheet lists from the selected Congress back; the current one is above the picked value, so go to an earlier one first
    await fireEvent.press(screen.getByText(new RegExp(`^${ordinal(C - 2)} \\(`)));
    const earlier = String(navigator.push.mock.calls.at(-1)?.[0]);
    expect(earlier).toContain(`congress=${C - 2}`);
    expect(earlier).not.toContain('offset=');
  });

  test('choosing the current Congress drops the Congress from the address', async () => {
    wide();
    stub = stubFetch({ 're:^/api/cg/amendment/': { body: { amendments: [{ congress: C, type: 'HAMDT', number: '1' }], pagination: { count: 1 } } } });
    // The sheet lists from the picked Congress back, so open it on the current one and then move the page to the previous one.
    function Host() {
      const [c, setC] = useState(String(C));
      return (
        <>
          <Pressable testID="move" onPress={() => setC(String(C - 1))} />
          <CollectionScreen colKey="amendments" params={{ congress: c }} />
        </>
      );
    }
    const { navigator } = await renderWithStore(<Host />);
    await screen.findAllByTestId('collection-row');
    await fireEvent.press(screen.getByRole('combobox', { name: /Congress/ }));
    await fireEvent.press(screen.getByTestId('move'));
    await fireEvent.press(screen.getByText(new RegExp(`^${ordinal(C)} \\(`)));
    const href = String(navigator.push.mock.calls.at(-1)?.[0]);
    expect(href).toMatch(/^\/browse\/amendments/);
    expect(href).not.toContain('congress=');
  });

  test('on a phone the Filters button names the chosen sub-filter and whether the page is filtered', async () => {
    stub = stubFetch({ 're:^/api/cg/committee/': { body: committees } });
    await renderWithStore(<CollectionScreen colKey="committees" params={{ chamber: 'house' }} />);
    await screen.findAllByTestId('collection-row');
    expect(screen.getByText('Filters · House')).toBeTruthy();
    await fireEvent.press(screen.getByText('Filters · House'));
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'ways');
    expect(screen.getByText('Hide filters · House · filtered')).toBeTruthy();
  });

  test('a collection with no section has no section tabs and no section in its eyebrow', async () => {
    (sectionOfCollection as jest.Mock).mockReturnValue(undefined);
    stub = stubFetch({ '/api/cg/house-requirement': { body: { houseRequirements: [{ number: 8070 }], pagination: { count: 1 } } } });
    await renderWithStore(<CollectionScreen colKey="requirements" params={{}} />);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull());
    expect(screen.queryByLabelText(/ lists$/)).toBeNull();
  });
});

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
