import { describe, expect, test } from '@jest/globals';
import { fireEvent, render, screen } from '@congress/test-utils/render';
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
  test('renders a table with both counts per row', () => {
    render(<DivergingBars rows={rows} leftLabel="Dems" rightLabel="Reps" middleLabel="Area" leftColor="red" rightColor="blue" caption="Bills" className="x" />);
    expect(screen.getByRole('region', { name: 'Bills' })).toHaveClass('x');
    expect(screen.getByRole('rowheader', { name: 'Tax' })).toBeInTheDocument();
    expect(screen.getByText('1,500')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Area' })).toBeInTheDocument();
  });
  test('defaults: no caption, empty rows', () => {
    render(<DivergingBars rows={[]} leftLabel="L" rightLabel="R" leftColor="a" rightColor="b" />);
    expect(screen.getByRole('region', { name: 'Chart' })).toBeInTheDocument();
  });
});

describe('ShareBars', () => {
  test('percent text by default, custom text and marks', () => {
    const { container } = render(
      <ShareBars
        color="red"
        scale={0.5}
        className="x"
        rows={[
          { key: 'a', label: 'A', value: 0.25, mark: 0.5 },
          { key: 'b', label: 'B', value: 0.1, text: 'ten' },
        ]}
      />,
    );
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(screen.getByText('ten')).toBeInTheDocument();
    expect(container.querySelectorAll('li')).toHaveLength(2);
    expect(container.querySelector('ul')).toHaveClass('x');
  });
});

describe('StateTileMap', () => {
  const tiles = [
    { code: 'OR', col: 1, row: 1, value: 41, label: 'Oregon', href: '/or', current: true },
    { code: 'WA', col: 2, row: 1, value: 3, label: 'Washington', href: '/wa' },
    { code: 'ID', col: 3, row: 1, value: 3000, text: '3k', label: 'Idaho' },
    { code: 'NV', col: 4, row: 1, value: null, label: 'Nevada', href: '/nv' },
    { code: 'UT', col: 5, row: 1, value: null, label: 'Utah' },
  ];
  test('links, current page, dashes and legend', () => {
    render(<StateTileMap tiles={tiles} aria-label="Bills by state" legend={['Low', 'High']} className="m" />);
    expect(screen.getByRole('list', { name: 'Bills by state' })).toBeInTheDocument();
    const or = screen.getByRole('link', { name: /OR 41/ });
    expect(or).toHaveAttribute('href', '/or');
    expect(or).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /WA/ })).not.toHaveAttribute('aria-current');
    expect(screen.getByText('3k')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getByText('Low')).toBeInTheDocument();
  });
  test('default legend', () => {
    render(<StateTileMap tiles={[]} aria-label="x" />);
    expect(screen.getByText('Fewer')).toBeInTheDocument();
    expect(screen.getByText('More')).toBeInTheDocument();
  });
});
