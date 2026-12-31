import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { Loading, ProgressBar, Spinner } from './ProgressBar.native';
import { colors } from './tokens.generated';

describe('Spinner', () => {
  test('a progressbar named Loading by default, or by label', async () => {
    await render(
      <>
        <Spinner />
        <Spinner label="Fetching bills" />
      </>,
    );
    expect(screen.getByLabelText('Loading').props.accessibilityRole).toBe('progressbar');
    expect(screen.getByLabelText('Fetching bills')).toBeTruthy();
    expect(screen.getByText('Fetching bills')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toContain('ActivityIndicator');
  });
});

describe('Loading', () => {
  test('busy progressbar named by its message', async () => {
    await render(<Loading msg="Counting…" />);
    const l = screen.getByRole('progressbar', { name: 'Counting…' });
    expect(l.props.accessibilityState.busy).toBe(true);
    expect(screen.getByText('Counting…')).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toContain('ActivityIndicator');
  });

  test('default message; an empty message is still named Loading', async () => {
    const { rerender } = await render(<Loading />);
    expect(screen.getByRole('progressbar', { name: 'Loading…' })).toBeTruthy();
    await rerender(<Loading msg={<></>} style={{ marginTop: 1 }} />);
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeTruthy();
  });
});

describe('ProgressBar', () => {
  test('exposes its value and the percentage', async () => {
    await render(<ProgressBar label="Supporters" value={12} max={50} />);
    const p = screen.getByRole('progressbar', { name: 'Supporters' });
    expect(p.props.accessibilityValue).toEqual({ min: 0, max: 50, now: 12, text: '24%' });
    expect(screen.getByText('24%')).toBeTruthy();
  });

  test('a custom value label', async () => {
    await render(<ProgressBar label="Pages" value={3} max={10} valueLabel="3 of 10" />);
    expect(screen.getByText('3 of 10')).toBeTruthy();
    expect(screen.getByRole('progressbar').props.accessibilityValue.text).toBe('3 of 10');
  });

  test('clamps to 0..100 and survives max 0; default max is 100', async () => {
    const { rerender } = await render(<ProgressBar label="x" value={200} max={100} />);
    expect(screen.getByText('100%')).toBeTruthy();
    await rerender(<ProgressBar label="x" value={-5} />);
    expect(screen.getByText('0%')).toBeTruthy();
    await rerender(<ProgressBar label="x" value={5} max={0} />);
    expect(screen.getByText('0%')).toBeTruthy();
  });

  test('the fill is the mark colour at the percentage width, square on a border track', async () => {
    await render(<ProgressBar label="x" value={25} />);
    const fill = JSON.stringify(screen.toJSON());
    expect(fill).toContain('"width":"25%"');
    expect(fill).toContain(colors.light.mark);
    expect(fill).toContain(colors.light.border);
    expect(fill).not.toContain('borderRadius');
    expect(StyleSheet.flatten(screen.getByRole('progressbar').props.style).gap).toBe(6);
  });
});
