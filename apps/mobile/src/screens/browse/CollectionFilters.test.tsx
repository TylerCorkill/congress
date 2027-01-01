import { useState } from 'react';
import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Pressable, type ScaledSize } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { currentCongress } from '@congress/core/format';
import { CollectionScreen } from './BrowseScreens';

// A collection's filters: the sub-filter and the Congress picker in the sheet, and the section tabs.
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
const openSheet = () => fireEvent.press(screen.getByTestId('filters-button'));
const committees = { committees: [{ systemCode: 'hswm00', chamber: 'House', name: 'Ways and Means' }], pagination: { count: 1 } };

describe('CollectionScreen filters', () => {
  test('the chamber filter: "Both chambers" clears it, another choice sets it', async () => {
    wide();
    stub = stubFetch({ 're:^/api/cg/committee/': { body: committees } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="committees" params={{ chamber: 'house' }} />);
    await screen.findAllByTestId('collection-row');
    await openSheet();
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
    await openSheet();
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
    await openSheet();
    await fireEvent.press(screen.getByRole('combobox', { name: /Congress/ }));
    await fireEvent.press(screen.getByTestId('move'));
    await fireEvent.press(screen.getByText(new RegExp(`^${ordinal(C)} \\(`)));
    const href = String(navigator.push.mock.calls.at(-1)?.[0]);
    expect(href).toMatch(/^\/browse\/amendments/);
    expect(href).not.toContain('congress=');
  });

  test('the Filters button counts what is set, and Clear filters drops it', async () => {
    stub = stubFetch({ 're:^/api/cg/committee/': { body: committees } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="committees" params={{ chamber: 'house', congress: String(C - 1) }} />);
    await screen.findAllByTestId('collection-row');
    expect(screen.getByRole('button', { name: 'Filters, 2 active' })).toBeTruthy();
    await openSheet();
    await fireEvent.changeText(screen.getByLabelText('Filter this page'), 'ways');
    await fireEvent.press(screen.getByRole('link', { name: 'Clear filters' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/browse/committees', { scroll: false });
    expect(screen.getByLabelText('Filter this page').props.value).toBe('');
  });

  test('the section tabs: the current one is selected, and another opens its list', async () => {
    stub = stubFetch({ 're:^/api/cg/committee/': { body: committees } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="committees" params={{}} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.filter((x) => x.props.accessibilityState.selected)).toHaveLength(1);
    await fireEvent.press(tabs[0]);
    expect(navigator.push).not.toHaveBeenCalled();
    await fireEvent.press(tabs[1]);
    expect(navigator.push).toHaveBeenCalledWith(expect.stringMatching(/^\/browse\//), undefined);
  });

  test('a long sub-filter is a list to pick from, a short one in the sheet; Done closes it', async () => {
    stub = stubFetch({ 're:^/api/cg/house-communication/': { body: { houseCommunications: [{ congress: C, number: 1, communicationType: { code: 'EC' } }], pagination: { count: 1 } } } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="house-communications" params={{}} />, { config: { demoKey: true } });
    await screen.findAllByTestId('collection-row');
    await openSheet();
    await fireEvent.press(screen.getByRole('combobox', { name: /Type/ }));
    await fireEvent.press(screen.getByText('Memorials'));
    expect(String(navigator.push.mock.calls.at(-1)?.[0])).toContain('type=ml');
    await fireEvent.press(screen.getByTestId('sheet-done'));
    expect(screen.queryByTestId('sheet-done')).toBeNull();
  });

  test('a tab for a list that is not a collection opens its own page', async () => {
    stub = stubFetch({ 're:^/api/cg/amendment/': { body: { amendments: [], pagination: { count: 0 } } } });
    const { navigator } = await renderWithStore(<CollectionScreen colKey="amendments" params={{}} />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Bills' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/', undefined);
  });

  test('a collection with no section has no section tabs and no section in its eyebrow', async () => {
    (sectionOfCollection as jest.Mock).mockReturnValue(undefined);
    stub = stubFetch({ '/api/cg/house-requirement': { body: { houseRequirements: [{ number: 8070 }], pagination: { count: 1 } } } });
    await renderWithStore(<CollectionScreen colKey="requirements" params={{}} />);
    await screen.findAllByTestId('collection-row');
    expect(screen.queryByLabelText(/ lists$/)).toBeNull();
  });
});

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};
