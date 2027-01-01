import { describe, expect, jest, test } from '@jest/globals';
import { Platform, StyleSheet, useColorScheme, useWindowDimensions } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { Button } from './Button.native';
import { RecordHero } from './RecordHero.native';
import { colors, type } from './tokens.generated';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: jest.fn(() => 'light') }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
const width = (w: number) => jest.mocked(useWindowDimensions).mockReturnValue({ width: w, height: 800, scale: 1, fontScale: 1 });
width(390);

type Node = { props: { style?: unknown }; parent: Node | null };
const flat = (n: Node) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

describe('RecordHero', () => {
  test('the number, a header title and an italic status on the band', async () => {
    await render(<RecordHero number="House vote 355" title="Farm Act" status="The House passed it." />);
    const header = screen.getByRole('header', { name: 'Farm Act' });
    expect(flat(header)).toMatchObject({ color: colors.light.onMasthead, textAlign: 'center', fontSize: type.phone.display.fontSize });
    expect(flat(screen.getByText('House vote 355')).color).toBe(colors.light.onMasthead);
    expect(flat(screen.getByText('The House passed it.')).fontFamily).toBe('LibreCaslonText_400Regular_Italic');
  });

  // Android cuts descenders off under a tighter line height than the font's own.
  test.each([
    ['android', false],
    ['ios', true],
  ] as const)('on %s the title keeps its line height: %s', async (os, keeps) => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(<RecordHero title="Judiciary" />);
    expect(flat(screen.getByRole('header')).lineHeight !== undefined).toBe(keeps);
    jest.restoreAllMocks();
    width(390);
  });

  test.each([
    [390, 'phone', 16, 40],
    [820, 'tablet', 32, 40],
    [1360, 'desktop', 40, 48],
  ] as const)('at %i: %s type, gutters and padding', async (w, step, gutter, pad) => {
    width(w);
    jest.mocked(useColorScheme).mockReturnValue('dark');
    await render(<RecordHero number="H.R. 1" title={'x'.repeat(96)} />);
    const header = screen.getByRole('header');
    expect(flat(header).fontSize).toBe(type[step].displaySm.fontSize);
    const box = header.parent!.parent!;
    expect(flat(box)).toMatchObject({ paddingHorizontal: gutter, paddingVertical: pad, maxWidth: 1200 });
    expect(flat(box.parent!).backgroundColor).toBe(colors.dark.band);
    jest.mocked(useColorScheme).mockReturnValue('light');
    width(390);
  });

  test('without a number only the title is drawn', async () => {
    await render(<RecordHero title="House vote 355" />);
    expect(screen.getByRole('header').parent!.children).toHaveLength(1);
  });

  test('without status or actions there is no empty element', async () => {
    await render(<RecordHero number="H.R. 1" title="A bill" actions={[false]} />);
    const group = screen.getByRole('header').parent!;
    expect(group.children).toHaveLength(2);
    expect(group.parent!.children).toHaveLength(1);
  });

  test('a button in the band has an on-masthead focus ring', async () => {
    await render(<RecordHero number="H.R. 1" title="A bill" actions={<Button>Share</Button>} />);
    const button = screen.getByRole('button', { name: 'Share' });
    await fireEvent(button, 'focus');
    expect(flat(screen.getByRole('button', { name: 'Share' }))).toMatchObject({ outlineColor: colors.light.onMasthead, outlineWidth: 3 });
  });
});

describe('RecordHero with a portrait', () => {
  const portrait = { url: 'https://example.test/p.jpg', name: 'Jane Doe' };
  const band = (extra = {}) => <RecordHero number="Senator, Ohio" title="Jane Doe" status="Independent" actions={<Button>Open</Button>} {...extra} />;
  const image = () => screen.getByLabelText('Portrait of Jane Doe');
  const box = () => screen.getByRole('header').parent!.parent!.parent!;

  // Android cuts descenders off under a tighter line height than the font's own.
  test.each([
    ['android', false],
    ['ios', true],
  ] as const)('on %s the title keeps its line height: %s', async (os, keeps) => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(<RecordHero title="Judiciary" />);
    expect(flat(screen.getByRole('header')).lineHeight !== undefined).toBe(keeps);
    jest.restoreAllMocks();
    width(390);
  });

  test.each([
    [390, 130, undefined, 'center'],
    [820, 150, 'row', 'left'],
    [1360, 170, 'row', 'left'],
  ])('at %i: %i wide, 4:5, in a gold rule', async (w, size, direction, textAlign) => {
    width(w);
    await render(band({ portrait }));
    expect(flat(image())).toMatchObject({ width: size, height: size * 1.25 });
    expect(flat(image().parent!)).toMatchObject({ borderWidth: 1, borderColor: colors.light.goldRule, padding: 4 });
    expect(flat(box()).flexDirection).toBe(direction);
    expect(flat(screen.getByRole('header')).textAlign).toBe(textAlign);
    width(390);
  });

  test('a failed picture leaves the centred band with no frame', async () => {
    width(820);
    await render(band({ portrait }));
    await fireEvent(image(), 'error');
    expect(screen.queryByLabelText('Portrait of Jane Doe')).toBeNull();
    expect(flat(screen.getByRole('header')).textAlign).toBe('center');
    const plain = screen.getByRole('header').parent!.parent!;
    expect(flat(plain).flexDirection).toBeUndefined();
    expect(plain.children).toHaveLength(2);
    width(390);
  });

  test('without a url there is no picture', async () => {
    await render(band({ portrait: { name: 'Jane Doe' } }));
    expect(screen.queryByLabelText('Portrait of Jane Doe')).toBeNull();
  });

  test('a long name still steps down', async () => {
    await render(<RecordHero title={'x'.repeat(96)} portrait={portrait} />);
    expect(flat(screen.getByRole('header')).fontSize).toBe(type.phone.displaySm.fontSize);
  });
});
