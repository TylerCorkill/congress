import { describe, expect, jest, test } from '@jest/globals';
import { useEffect } from 'react';
import { StyleSheet, Text as RNText, useWindowDimensions } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { DetailLayout, FactList, Frame, RecordSection } from './RecordPage.native';
import { colors, type } from './tokens.generated';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
const width = (w: number, fontScale = 1) => jest.mocked(useWindowDimensions).mockReturnValue({ width: w, height: 800, scale: 1, fontScale });
width(390);

type Node = { props: { style?: unknown }; parent: Node | null };
const flat = (n: Node) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

describe('RecordSection', () => {
  test('a header, the note and the content', async () => {
    await render(
      <RecordSection title="How the House voted" note="A note.">
        Body
      </RecordSection>,
    );
    expect(flat(screen.getByRole('header', { name: 'How the House voted' })).fontSize).toBe(type.phone.section.fontSize);
    expect(flat(screen.getByText('A note.')).color).toBe(colors.light.muted);
    expect(screen.getByText('Body')).toBeTruthy();
  });
  test('no note: no empty element; no content: nothing', async () => {
    await render(
      <RecordSection title="T">
        <RNText>Body</RNText>
      </RecordSection>,
    );
    expect(screen.getByRole('header').parent!.children).toHaveLength(2);
    const { toJSON } = await render(<RecordSection title="T">{false}</RecordSection>);
    expect(toJSON()).toBeNull();
  });
});

describe('Frame', () => {
  test.each([
    [390, 20, 16],
    [820, 24, 20],
  ])('at %i: two lines on surface and a centred header', async (w, pad, bottom) => {
    width(w);
    await render(<Frame title="At a glance">Body</Frame>);
    const title = screen.getByRole('header', { name: 'At a glance' });
    expect(flat(title).textAlign).toBe('center');
    const inner = title.parent!;
    expect(flat(inner)).toMatchObject({ borderWidth: 1, borderColor: colors.light.borderStrong, backgroundColor: colors.light.surface, paddingHorizontal: pad, paddingBottom: bottom });
    expect(flat(inner.parent!)).toMatchObject({ borderWidth: 1, borderColor: colors.light.borderStrong, padding: 4 });
    expect(flat(inner.parent!).flexBasis).toBeUndefined();
    width(390);
  });
  test('no content: nothing', async () => {
    const { toJSON } = await render(<Frame title="At a glance">{null}</Frame>);
    expect(toJSON()).toBeNull();
  });
});

describe('FactList', () => {
  test('0 and a node are kept, empty values are left out', async () => {
    await render(
      <FactList
        facts={[
          { label: 'Bill', value: <RNText>H.R. 1</RNText> },
          { label: 'Cosponsors', value: 0 },
          { label: 'Undefined', value: undefined },
          { label: 'Null', value: null },
          { label: 'False', value: false },
          { label: 'Empty', value: '' },
        ]}
      />,
    );
    for (const text of ['Bill', 'H.R. 1', 'Cosponsors', '0']) expect(screen.getByText(text)).toBeTruthy();
    for (const text of ['Undefined', 'Null', 'False', 'Empty']) expect(screen.queryByText(text)).toBeNull();
  });
  test('with large text the label goes over the value', async () => {
    width(390, 2);
    await render(<FactList facts={[{ label: 'Result', value: 'Passed' }]} />);
    const label = screen.getByText('Result');
    expect(flat(label.parent!).flexDirection).toBe('column');
    expect(flat(label).width).toBeUndefined();
    width(390);
  });
  test('no facts: nothing', async () => {
    const { toJSON } = await render(<FactList facts={[{ label: 'A', value: null }]} />);
    expect(toJSON()).toBeNull();
  });
});

test('the label column of the facts grows with the text', async () => {
  const facts = [{ label: 'Cosponsors', value: '41' }];
  width(390, 1.3);
  await render(<FactList facts={facts} />);
  expect(flat(screen.getByText('Cosponsors')).width).toBeCloseTo(145.6);
  width(390, 0.85);
  await render(<FactList facts={facts} />);
  expect(flat(screen.getAllByText('Cosponsors').at(-1)!).width).toBe(112);
  width(390);
});

describe('DetailLayout', () => {
  const page = () =>
    render(
      <DetailLayout aside={<Frame title="By party">Table</Frame>}>
        <RNText testID="main">Sections</RNText>
      </DetailLayout>,
    );
  const parts = () => {
    const column = screen.getByTestId('main').parent!;
    const frame = screen.getByRole('header').parent!.parent!;
    return { column, frame, aside: frame.parent!, root: column.parent! };
  };

  test('phone: stacked', async () => {
    await page();
    const { root, aside, frame, column } = parts();
    expect(flat(root)).toMatchObject({ gap: 40 });
    expect(flat(column).gap).toBe(40);
    expect(flat(aside).flexDirection).toBeUndefined();
    expect(flat(frame).flexGrow).toBeUndefined();
  });
  test('stacked with no sections: the frames are the only child, with no gap over them', async () => {
    await render(<DetailLayout aside={<Frame title="By party">Table</Frame>}>{null}</DetailLayout>);
    const aside = screen.getByRole('header').parent!.parent!.parent!;
    expect(aside.parent!.children).toEqual([aside]);
  });
  test('tablet: frames in a wrapping row, each growing', async () => {
    width(820);
    await page();
    const { aside, frame } = parts();
    expect(flat(aside)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', gap: 32 });
    expect(flat(frame)).toMatchObject({ flexGrow: 1, flexBasis: '40%' });
    width(390);
  });
  test('desktop: a 350 aside beside the sections', async () => {
    width(1100);
    await page();
    const { root, aside, column } = parts();
    expect(flat(root)).toMatchObject({ flexDirection: 'row', gap: 64 });
    expect(flat(column)).toMatchObject({ flex: 1, gap: 48 });
    expect(flat(aside).width).toBe(350);
    width(390);
  });
  test.each([820, 1360])('large text at %i: stacked', async (w) => {
    width(w, 2);
    await page();
    const { root, aside, frame } = parts();
    expect(flat(root)).toEqual({ gap: 40 });
    expect(flat(aside).flexDirection).toBeUndefined();
    expect(flat(aside).width).toBeUndefined();
    expect(flat(frame).flexGrow).toBeUndefined();
    width(390);
  });
  test('the frames are mounted again only when they go between stacked and two across', async () => {
    let mounts = 0;
    function Probe() {
      useEffect(() => {
        mounts += 1;
      }, []);
      return <RNText>Table</RNText>;
    }
    const tree = () => (
      <DetailLayout
        aside={
          <Frame title="By party">
            <Probe />
          </Frame>
        }
      >
        <RNText>Sections</RNText>
      </DetailLayout>
    );
    width(390);
    const { rerender } = await render(tree());
    const at = async (w: number) => {
      width(w);
      await rerender(tree());
      return mounts;
    };
    expect(await at(600)).toBe(1);
    expect(await at(820)).toBe(2);
    expect(await at(900)).toBe(2);
    expect(await at(1100)).toBe(3);
    expect(await at(1200)).toBe(3);
    expect(await at(390)).toBe(3);
  });

  test('no aside: only the sections', async () => {
    width(1100);
    await render(
      <DetailLayout aside={null}>
        <RNText testID="main">Sections</RNText>
      </DetailLayout>,
    );
    expect(screen.getByTestId('main').parent!.parent!.children).toHaveLength(1);
    width(390);
  });
});
