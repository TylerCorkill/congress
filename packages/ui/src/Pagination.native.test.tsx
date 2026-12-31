import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { Pagination } from './Pagination.native';
import { colors } from './tokens.generated';

const setWindow = (width: number) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale: 1 } });
afterEach(() => setWindow(390));

const hrefFor = (o: number) => `/list?offset=${o}`;

describe('Pagination (phone)', () => {
  test('Previous, "Page N" and Next; page changes go through the navigator without scrolling', async () => {
    setWindow(390);
    const { navigator } = await renderWithStore(<Pagination offset={20} size={10} total={95} hrefFor={hrefFor} />);
    expect(screen.getByLabelText('Pages')).toBeTruthy();
    expect(screen.getByText('Page 3')).toBeTruthy();
    expect(screen.queryByText(/of 95/)).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Previous' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/list?offset=10', { scroll: false });
    await fireEvent.press(screen.getByRole('link', { name: 'Next' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/list?offset=30', { scroll: false });
  });

  test('first page disables Previous; last page disables Next; the previous offset never goes negative', async () => {
    setWindow(390);
    const { rerender, navigator } = await renderWithStore(<Pagination offset={0} size={10} total={25} hrefFor={hrefFor} labels={['Newer', 'Older']} />);
    expect(screen.getByRole('link', { name: 'Newer', disabled: true })).toBeTruthy();
    await rerender(<Pagination offset={20} size={10} total={25} hrefFor={hrefFor} labels={['Newer', 'Older']} />);
    expect(screen.getByRole('link', { name: 'Older', disabled: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Newer' }));
    expect(navigator.push).toHaveBeenCalledWith('/list?offset=10', { scroll: false });
  });

  test('a single page shows no page label; a custom aria-label names the group', async () => {
    setWindow(390);
    await renderWithStore(<Pagination offset={0} size={10} total={5} hrefFor={hrefFor} aria-label="Bill pages" style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('Bill pages')).toBeTruthy();
    expect(screen.queryByText('Page 1')).toBeNull();
  });
});

describe('Pagination (wide)', () => {
  test('shows the range, numbered pages with gaps and the current page', async () => {
    setWindow(900);
    const { navigator } = await renderWithStore(<Pagination offset={50} size={10} total={1000} hrefFor={hrefFor} />);
    expect(screen.getByText('51–60 of 1,000')).toBeTruthy();
    expect(screen.getByLabelText('Page 6, current page').props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('link', { name: 'Page 1' })).toBeTruthy();
    const look = (n: unknown) => StyleSheet.flatten((n as { props: { style?: never } }).props.style) as Record<string, unknown>;
    expect(look(screen.getByLabelText('Page 6, current page'))).toMatchObject({ borderRadius: 0, borderColor: colors.light.accent, backgroundColor: colors.light.surface });
    expect(look(screen.getByRole('link', { name: 'Page 7' }))).toMatchObject({ borderRadius: 0, borderColor: colors.light.borderStrong, backgroundColor: colors.light.surface });
    expect(screen.getByRole('link', { name: 'Page 100' })).toBeTruthy();
    expect(screen.getAllByText('…', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.queryByText('Page 6')).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'Page 7' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/list?offset=60', { scroll: false });
  });

  test('the range stops at the total', async () => {
    setWindow(900);
    await renderWithStore(<Pagination offset={20} size={10} total={25} hrefFor={hrefFor} />);
    expect(screen.getByText('21–25 of 25')).toBeTruthy();
  });

  test('numbered={false} or a single page hides the numbers; no total hides the range', async () => {
    setWindow(900);
    const { rerender } = await renderWithStore(<Pagination offset={10} size={10} total={100} hrefFor={hrefFor} numbered={false} />);
    expect(screen.queryByRole('link', { name: 'Page 1' })).toBeNull();
    await rerender(<Pagination offset={0} size={10} total={0} hrefFor={hrefFor} />);
    expect(screen.queryByText(/of/)).toBeNull();
  });

  test('"Per page" select changes the size', async () => {
    setWindow(900);
    const onSizeChange = jest.fn();
    await renderWithStore(<Pagination offset={0} size={10} total={100} hrefFor={hrefFor} sizes={[10, 25, 50]} onSizeChange={onSizeChange} />);
    expect(screen.getByText('Per page')).toBeTruthy();
    await fireEvent.press(screen.getByRole('combobox', { name: 'Results per page' }));
    await fireEvent.press(screen.getByLabelText('25'));
    expect(onSizeChange).toHaveBeenCalledWith(25);
  });

  test('no per page select without onSizeChange', async () => {
    setWindow(900);
    await renderWithStore(<Pagination offset={0} size={10} total={100} hrefFor={hrefFor} sizes={[10]} />);
    expect(screen.queryByText('Per page')).toBeNull();
  });
});
