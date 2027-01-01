import { describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-aria-components';
import { fireEvent, render, screen, within } from '@congress/test-utils/render';
import { Avatar } from './Avatar';
import { Badge, Party, VoteTag, Pill } from './Pill';
import { Card, ErrorBox, Fact, Facts, Notice, Section } from './Card';
import { Empty, Spacer, Stack } from './layout';
import { Check, ChevronDown, Close } from './icons';
import { DivergingBars } from './DivergingBars';
import { ShareBars } from './ShareBars';
import { StateTileMap } from './StateTileMap';
import { cx as stylesCx, withBase } from './styles';

describe('Avatar', () => {
  test('shows the photo, then initials when it fails', () => {
    const { container } = render(<Avatar url="http://x/y.png" name="Rep. Jane Doe" size="lg" />);
    const img = container.querySelector('img')!;
    expect(img).toHaveClass('size-24');
    fireEvent.error(img);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('JD')).toHaveAttribute('aria-hidden', 'true');
  });
  test('no url: initials, md size', () => {
    render(<Avatar name="Sen. Cher" />);
    expect(screen.getByText('C')).toHaveClass('size-13');
  });
});

describe('Pill family', () => {
  test('Party, VoteTag, Badge', () => {
    const { container, rerender } = render(<Party party="Democratic" />);
    expect(screen.getByText('Democratic')).toHaveClass('text-dem');
    rerender(<Party party="R">Rep</Party>);
    expect(screen.getByText('Rep')).toHaveClass('text-rep');
    rerender(<Party party={null} />);
    expect(container.firstElementChild).toHaveClass('text-ind');
    rerender(<VoteTag vote="Yes" />);
    expect(screen.getByText('Yes')).toHaveClass('text-yes');
    rerender(<VoteTag vote="Not Voting">Absent</VoteTag>);
    expect(screen.getByText('Absent')).toHaveClass('text-muted');
    rerender(<Badge className="extra">3</Badge>);
    expect(screen.getByText('3')).toHaveClass('extra');
    rerender(<Pill>Plain</Pill>);
    expect(screen.getByText('Plain')).toHaveClass('text-muted');
  });
});

describe('Card pieces', () => {
  test('Card as element, padded, id', () => {
    const { container } = render(
      <Card as="section" padded id="c" className="x">
        hi
      </Card>,
    );
    const el = container.firstElementChild!;
    expect(el.tagName).toBe('SECTION');
    expect(el).toHaveAttribute('id', 'c');
    expect(el).toHaveClass('px-4.5', 'x');
  });
  test('Card default is an unpadded div', () => {
    const { container } = render(<Card>hi</Card>);
    expect(container.firstElementChild!.tagName).toBe('DIV');
    expect(container.firstElementChild).not.toHaveClass('px-4.5');
  });
  test('Section renders title and aside, or nothing', () => {
    const { container, rerender } = render(
      <Section title="T" aside={<i>aside</i>} id="s">
        body
      </Section>,
    );
    expect(screen.getByRole('heading', { name: 'T' })).toBeInTheDocument();
    expect(screen.getByText('aside')).toBeInTheDocument();
    rerender(<Section title="T">{null}</Section>);
    expect(container).toBeEmptyDOMElement();
  });
  test('Facts and Fact', () => {
    const { container } = render(
      <Facts className="f">
        <Fact name="Votes">0</Fact>
        <Fact name="Empty">{''}</Fact>
      </Facts>,
    );
    expect(container.firstElementChild).toHaveClass('f');
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(container).not.toHaveTextContent('Empty');
  });
  test('an ordinary notice is a status, whatever its tone, with no colour of its own', () => {
    const { rerender } = render(<Notice>info</Notice>);
    for (const tone of [undefined, 'info', 'warning', 'success'] as const) {
      rerender(
        <Notice tone={tone} className="n">
          t
        </Notice>,
      );
      expect(screen.getByRole('status')).toHaveClass('border-line-strong', 'bg-surface', 'text-ink', 'n');
      expect(screen.queryByRole('alert')).toBeNull();
    }
  });
  test('a word too long for the box breaks, rather than widening the page', () => {
    render(<Notice>{'x'.repeat(300)}</Notice>);
    expect(screen.getByRole('status')).toHaveClass('wrap-anywhere');
  });
  test.each([
    ['urgent', <Notice key="u" urgent>bad</Notice>],
    ['the danger tone', <Notice key="d" tone="danger">bad</Notice>],
    ['an ErrorBox', <ErrorBox key="e">bad</ErrorBox>],
  ])('%s is exactly one alert, with no live region inside', (_name, el) => {
    const { container } = render(el);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('status')).toBeNull();
    expect(container.querySelectorAll('[role], [aria-live]')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('bad');
    expect(screen.getByRole('alert')).toHaveClass('text-ink', 'bg-surface');
  });
  test('urgent overrides the tone', () => {
    render(
      <Notice tone="danger" urgent={false}>
        calm
      </Notice>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('calm');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  test('the title is bold above the text, the action under it', () => {
    render(
      <Notice title="Heads up" action={<button type="button">Go</button>}>
        body
      </Notice>,
    );
    const box = screen.getByRole('status');
    expect([...box.children].map((c) => c.textContent)).toEqual(['Heads up', 'body', 'Go']);
    expect(screen.getByText('Heads up')).toHaveClass('font-bold');
  });
  test('a title alone draws no empty body', () => {
    render(<Notice title="Only a title" />);
    expect(screen.getByRole('status').children).toHaveLength(1);
  });
  test('ErrorBox takes a title and an action, left-aligned with room around it', () => {
    render(
      <ErrorBox title="Could not load" action={<button type="button">Try again</button>}>
        Failed
      </ErrorBox>,
    );
    const box = screen.getByRole('alert');
    expect(box).toHaveClass('m-4', 'items-start');
    expect(box).toHaveTextContent('Could not loadFailedTry again');
    expect(box).not.toHaveTextContent('⚠');
  });
});

describe('layout, icons, styles', () => {
  test('layout primitives', () => {
    const { container } = render(
      <>
        <Stack className="s">a</Stack>
        <Stack>b</Stack>
        <Empty className="e">c</Empty>
        <Empty>d</Empty>
        <Spacer />
      </>,
    );
    expect(container.querySelector('.s')).toHaveClass('flex-col');
    expect(container.querySelector('.e')).toHaveClass('text-muted');
    expect(container.querySelector('span.flex-1')).toBeInTheDocument();
  });
  test('icons are decorative svgs', () => {
    const { container } = render(
      <>
        <Check />
        <ChevronDown className="a" />
        <Close className="b" />
      </>,
    );
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(3);
    svgs.forEach((s) => expect(s).toHaveAttribute('aria-hidden', 'true'));
  });
  test('withBase composes strings and functions', () => {
    const fn = withBase<object>('mine', 'base') as unknown as (v: object) => string;
    expect(fn({ defaultClassName: undefined })).toBe('base mine');
    expect(stylesCx('a', false)).toBe('a');
  });
});

describe('DivergingBars', () => {
  const rows = [
    { key: 'a', label: 'Health', left: 10, right: 5 },
    { key: 'b', label: 'Tax', left: 0, right: 1500 },
  ];
  test('a table with both counts per row, square bars on one scale and no bar for 0', () => {
    const { container } = render(<DivergingBars rows={rows} leftLabel="Dems" rightLabel="Reps" middleLabel="Area" leftColor="red" rightColor="blue" caption="Bills" className="x" />);
    expect(screen.getByRole('table', { name: 'Bills' })).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('x', '@container');
    expect(screen.getByRole('rowheader', { name: 'Tax' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Area' })).toBeInTheDocument();
    expect(screen.getByText('1,500')).toHaveStyle({ width: '5ch' });
    const bars = container.querySelectorAll<HTMLElement>('[style*="background"]');
    // three: Tax has no Democrats
    expect(Array.from(bars, (b) => b.style.background)).toEqual(['red', 'blue', 'blue']);
    expect(bars[1].style.width).toBe(`${(5 / 1500) * 100}%`);
    expect(bars[1]).toHaveClass('min-w-0.5');
    expect(bars[1].className).not.toMatch(/rounded/);
    expect(screen.getAllByRole('row')[1]).toHaveClass('border-t');
  });
  test('defaults: no caption, empty rows', () => {
    render(<DivergingBars rows={[]} leftLabel="L" rightLabel="R" leftColor="a" rightColor="b" />);
    expect(screen.getByRole('table')).not.toHaveAccessibleName();
  });
});

describe('ShareBars', () => {
  test('percent text by default, custom text, and a legend with the tick in words', () => {
    const { container } = render(
      <ShareBars
        color="red"
        lineNote="The line marks half."
        barLabel="Oregon"
        scale={0.5}
        className="x"
        rows={[
          { key: 'a', label: 'A', value: 0.25, mark: 0.5 },
          { key: 'b', label: 'B', value: 0.001, text: 'tiny' },
          { key: 'c', label: 'C', value: 0 },
        ]}
      />,
    );
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByText('tiny')).toBeInTheDocument();
    expect(screen.getByText('The line marks half.')).toBeInTheDocument();
    expect(screen.getByText('Oregon')).toBeInTheDocument();
    expect(container.querySelectorAll('li')).toHaveLength(3);
    expect(container.firstChild).toHaveClass('x', '@container');
    // no track behind a bar, and none for 0
    expect(container.querySelectorAll('li .bg-surface-2')).toHaveLength(0);
    const fills = container.querySelectorAll<HTMLElement>('li [style*="background"]');
    expect(fills).toHaveLength(2);
    expect(fills[1]).toHaveClass('min-w-0.5');
  });
  test('no legend without a mark', () => {
    render(<ShareBars color="red" lineNote="The line marks half." rows={[{ key: 'a', label: 'A', value: 1 }]} />);
    expect(screen.queryByText('The line marks half.')).toBeNull();
  });
  test('the legend needs no bar label', () => {
    const { container } = render(<ShareBars color="red" lineNote="The line marks half." rows={[{ key: 'a', label: 'A', value: 1, mark: 0.5 }]} />);
    expect(container.querySelectorAll('p > span')).toHaveLength(1);
  });
});

describe('StateTileMap', () => {
  const tiles = [
    { code: 'OR', col: 1, row: 1, value: 41, label: 'Oregon', href: '/or', current: true },
    { code: 'WA', col: 2, row: 1, value: 3, label: 'Washington', href: '/wa' },
    { code: 'ID', col: 3, row: 1, value: 3000, text: '3k', label: 'Idaho' },
    { code: 'NV', col: 4, row: 1, value: null, label: 'Nevada', href: '/nv' },
    { code: 'UT', col: 5, row: 1, value: null, label: 'Utah' },
    { code: 'AZ', col: 6, row: 1, value: 0, label: 'Arizona', href: '/az' },
  ];
  test('links, current page, dashes and the legend of ranges', () => {
    render(<StateTileMap tiles={tiles} aria-label="Bills by state" unit="bills per member" className="m" />);
    expect(screen.getByRole('list', { name: 'Bills by state' })).toBeInTheDocument();
    const or = screen.getByRole('link', { name: /^OR 41/ });
    expect(or).toHaveAttribute('href', '/or');
    expect(or).toHaveAttribute('aria-current', 'page');
    expect(or).toHaveClass('ring-3', 'ring-current', 'bg-scale-3', 'text-on-scale-low', 'border-mark');
    expect(screen.getByRole('link', { name: /WA/ })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: /WA/ })).toHaveClass('bg-scale-2', 'data-hovered:ring-2');
    // No data is a dash on the plain tile; 0 is a 0 on one.
    expect(screen.getByRole('link', { name: /^NV/ })).toHaveClass('bg-bg');
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /^AZ 0/ })).toHaveClass('bg-bg');
    expect(within(screen.getByRole('list', { name: 'Legend' })).getAllByRole('listitem').map((i) => i.textContent)).toEqual(['0', '3', '41', '3k']);
    expect(screen.getByText('bills per member')).toBeInTheDocument();
  });
  test('numbers are only hidden from view when narrow, and stay in the name', () => {
    render(<StateTileMap tiles={tiles} aria-label="x" />);
    expect(screen.getByText('41', { selector: 'a span' })).toHaveClass('max-tablet:sr-only');
  });
  test('numbers={false} leaves them to be read, at every width', () => {
    render(<StateTileMap tiles={tiles} aria-label="x" numbers={false} />);
    expect(screen.getByText('41', { selector: 'a span' })).toHaveClass('sr-only');
    expect(screen.getByText('41', { selector: 'a span' })).not.toHaveClass('max-tablet:sr-only');
  });
  test('Tab reaches every linked tile with the focus ring, and Enter opens it, keeping the scroll position', async () => {
    const user = userEvent.setup();
    const navigate = jest.fn();
    render(
      <RouterProvider navigate={navigate}>
        <StateTileMap tiles={tiles} aria-label="x" routerOptions={{ scroll: false }} />
      </RouterProvider>,
    );
    for (const t of tiles.filter((x) => x.href)) {
      await user.tab();
      const link = document.activeElement!;
      expect(link).toHaveAttribute('href', t.href);
      expect(link).toHaveAttribute('data-focus-visible', 'true');
      expect(link).toHaveClass('data-focus-visible:outline-3');
      await user.keyboard('{Enter}');
      expect(navigate).toHaveBeenLastCalledWith(t.href, { scroll: false });
    }
  });
  test('no tiles: no legend entries and no unit', () => {
    const { container } = render(<StateTileMap tiles={[]} aria-label="x" />);
    expect(container.querySelectorAll('li')).toHaveLength(0);
  });
});
