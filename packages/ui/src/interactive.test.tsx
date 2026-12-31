import { useState, type ReactNode } from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-aria-components';
import { render, screen, within } from '@congress/test-utils/render';
import { Button, LinkButton, ToggleButton } from './Button';
import { Checkbox, Switch } from './Checkbox';
import { Pagination } from './Pagination';
import { Loading, ProgressBar, Spinner } from './ProgressBar';
import { SegmentedControl } from './SegmentedControl';
import { ComboBox, Select } from './Select';
import { Tab, TabList, TabPanel, Tabs } from './Tabs';
import { SearchField, TextField } from './TextField';
import { Tooltip } from './Tooltip';

const withRouter = (navigate: (to: string, o?: unknown) => void, ui: ReactNode) => <RouterProvider navigate={navigate as never}>{ui}</RouterProvider>;

describe('Button family', () => {
  test('Button presses, variants, disabled', async () => {
    const user = userEvent.setup();
    const onPress = jest.fn();
    const { rerender } = render(<Button onPress={onPress}>Go</Button>);
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    rerender(
      <Button variant="primary" className="mine" isDisabled onPress={onPress}>
        Go
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'Go' });
    expect(b).toBeDisabled();
    expect(b).toHaveClass('mine', 'bg-button');
    await user.click(b);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('LinkButton navigates through the router', async () => {
    const user = userEvent.setup();
    const navigate = jest.fn();
    render(
      withRouter(
        navigate,
        <LinkButton href="/members" variant="quiet" routerOptions={{ scroll: false }}>
          Members
        </LinkButton>,
      ),
    );
    const link = screen.getByRole('link', { name: 'Members' });
    expect(link).toHaveAttribute('href', '/members');
    await user.click(link);
    expect(navigate).toHaveBeenCalledWith('/members', { scroll: false });
  });

  test('ToggleButton toggles in both variants', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = render(<ToggleButton onChange={onChange}>Crossed</ToggleButton>);
    const b = screen.getByRole('button', { name: 'Crossed' });
    expect(b).toHaveAttribute('aria-pressed', 'false');
    await user.click(b);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(b).toHaveAttribute('aria-pressed', 'true');
    expect(b).toHaveAttribute('data-selected', 'true');
    rerender(
      <ToggleButton variant="icon" aria-label="Star" className="c">
        *
      </ToggleButton>,
    );
    expect(screen.getByRole('button', { name: 'Star' })).toHaveClass('c', 'min-h-11');
  });
});

describe('Checkbox and Switch', () => {
  test('Checkbox toggles with the keyboard and can be indeterminate', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = render(<Checkbox onChange={onChange}>Agree</Checkbox>);
    const box = screen.getByRole('checkbox', { name: 'Agree' });
    await user.tab();
    await user.keyboard(' ');
    expect(onChange).toHaveBeenCalledWith(true);
    expect(box).toBeChecked();
    rerender(
      <Checkbox isIndeterminate className="x">
        All
      </Checkbox>,
    );
    expect(screen.getByRole('checkbox', { name: 'All' })).toBePartiallyChecked();
  });
  test('Switch toggles and disables', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = render(<Switch onChange={onChange}>Counts</Switch>);
    await user.click(screen.getByRole('switch', { name: 'Counts' }));
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(
      <Switch isDisabled className="y">
        Counts
      </Switch>,
    );
    expect(screen.getByRole('switch', { name: 'Counts' })).toBeDisabled();
  });
  const control = (role: string) => screen.getByRole(role).closest('label')!.querySelector('[aria-hidden="true"]')!;
  test('a square box in a 44px row: filled when checked or indeterminate, dashed and unfilled when disabled', () => {
    const { rerender } = render(<Checkbox>Agree</Checkbox>);
    expect(screen.getByRole('checkbox').closest('label')).toHaveClass('min-h-11', 'min-w-11', 'data-disabled:text-muted');
    expect(control('checkbox')).toHaveClass('size-4.5', 'border', 'border-line-strong', 'group-data-focus-visible:outline-3');
    expect(control('checkbox').className).not.toMatch(/rounded/);
    expect(control('checkbox').children).toHaveLength(0);
    rerender(<Checkbox isSelected>Agree</Checkbox>);
    expect(control('checkbox')).toHaveClass('bg-accent', 'border-accent');
    expect(control('checkbox').querySelector('svg')).not.toBeNull();
    rerender(
      <Checkbox isSelected isIndeterminate>
        Agree
      </Checkbox>,
    );
    expect(control('checkbox').querySelector('svg')).toBeNull();
    expect(control('checkbox').querySelector('span')).toHaveClass('bg-current');
    rerender(
      <Checkbox isSelected isDisabled>
        Agree
      </Checkbox>,
    );
    expect(control('checkbox')).toHaveClass('border-dashed', 'text-muted');
    expect(control('checkbox')).not.toHaveClass('bg-accent');
    expect(control('checkbox').querySelector('svg')).not.toBeNull();
  });
  test('Switch: Space toggles; a square track and thumb that does not slide; on moves the thumb and fills the track', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Switch>Counts</Switch>);
    const thumb = () => control('switch').firstElementChild!;
    expect(screen.getByRole('switch').closest('label')).toHaveClass('min-h-11', 'min-w-11');
    expect(control('switch')).toHaveClass('border-line-strong', 'bg-surface', 'group-data-focus-visible:outline-3');
    expect(thumb()).toHaveClass('bg-line-strong');
    expect(thumb()).not.toHaveClass('translate-x-4');
    await user.tab();
    await user.keyboard(' ');
    expect(screen.getByRole('switch')).toBeChecked();
    expect(control('switch')).toHaveClass('bg-accent');
    expect(thumb()).toHaveClass('bg-on-accent', 'translate-x-4');
    expect(control('switch').outerHTML).not.toMatch(/transition|rounded/);
    rerender(
      <Switch isSelected isDisabled>
        Counts
      </Switch>,
    );
    expect(control('switch')).toHaveClass('border-dashed');
    expect(control('switch')).not.toHaveClass('bg-accent');
    expect(thumb()).toHaveClass('bg-muted', 'translate-x-4');
  });
});

describe('Pagination', () => {
  const hrefFor = (o: number) => `/p?offset=${o}`;
  test('numbered middle page: numbers, gaps, current page, links', async () => {
    const user = userEvent.setup();
    const navigate = jest.fn();
    render(withRouter(navigate, <Pagination offset={100} size={20} total={1234} hrefFor={hrefFor} className="pg" />));
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(nav).toHaveClass('pg');
    expect(nav).toHaveTextContent('101–120 of 1,234');
    expect(nav).toHaveTextContent('Page 6');
    expect(screen.getByText('6', { selector: '[aria-current="page"]' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/p?offset=80');
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/p?offset=120');
    const p7 = screen.getByRole('link', { name: 'Page 7' });
    expect(p7).toHaveClass('rounded-none', 'border-line-strong', 'bg-surface');
    expect(screen.getByText('6', { selector: '[aria-current="page"]' })).toHaveClass('rounded-none', 'border-accent!', 'text-body-strong', 'bg-surface');
    expect(p7).toHaveAttribute('href', '/p?offset=120');
    await user.click(p7);
    expect(navigate).toHaveBeenCalledWith('/p?offset=120', { scroll: false });
    expect(nav.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0);
  });
  test('first page: previous disabled; last page: next disabled', () => {
    const { rerender } = render(withRouter(jest.fn(), <Pagination offset={0} size={20} total={50} hrefFor={hrefFor} aria-label="Bills pages" />));
    expect(screen.getByRole('navigation', { name: 'Bills pages' })).toBeInTheDocument();
    expect(screen.getByText('Previous')).not.toHaveAttribute('href');
    expect(screen.getByText('Previous')).toHaveAttribute('aria-disabled', 'true');
    rerender(withRouter(jest.fn(), <Pagination offset={40} size={20} total={50} hrefFor={hrefFor} />));
    expect(screen.getByText('Next')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/p?offset=20');
    expect(screen.getByRole('navigation')).toHaveTextContent('41–50 of 50');
  });
  test('previous clamps at 0', () => {
    render(withRouter(jest.fn(), <Pagination offset={5} size={20} total={50} hrefFor={hrefFor} />));
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/p?offset=0');
  });
  test('not numbered, custom labels; empty and single-page lists', () => {
    const { rerender } = render(withRouter(jest.fn(), <Pagination offset={20} size={20} total={100} hrefFor={hrefFor} numbered={false} labels={['Newer', 'Older']} />));
    expect(screen.getByRole('link', { name: 'Newer' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Older' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Page \d/ })).toBeNull();
    rerender(withRouter(jest.fn(), <Pagination offset={0} size={20} total={0} hrefFor={hrefFor} />));
    expect(screen.getByRole('navigation')).not.toHaveTextContent('of');
    expect(screen.queryByText(/Page 1/)).toBeNull();
    rerender(withRouter(jest.fn(), <Pagination offset={0} size={20} total={10} hrefFor={hrefFor} />));
    expect(screen.queryByText(/Page 1/)).toBeNull();
    expect(screen.queryByText('1', { selector: '[aria-current="page"]' })).toBeNull();
  });
  test('per-page select calls onSizeChange', async () => {
    const user = userEvent.setup();
    const onSizeChange = jest.fn();
    const { rerender } = render(withRouter(jest.fn(), <Pagination offset={0} size={20} total={100} hrefFor={hrefFor} sizes={[20, 50]} onSizeChange={onSizeChange} />));
    await user.click(screen.getByRole('button', { name: /Results per page/ }));
    await user.click(await screen.findByRole('option', { name: '50' }));
    expect(onSizeChange).toHaveBeenCalledWith(50);
    rerender(withRouter(jest.fn(), <Pagination offset={0} size={20} total={100} hrefFor={hrefFor} sizes={[20, 50]} />));
    expect(screen.queryByText('Per page')).toBeNull();
  });
});

describe('Progress', () => {
  test('Spinner and Loading', () => {
    const { rerender } = render(<Spinner className="s" />);
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toHaveClass('s', 'text-muted');
    expect(screen.getByRole('progressbar')).toHaveTextContent('Loading');
    rerender(<Spinner label="Fetching" />);
    expect(screen.getByRole('progressbar', { name: 'Fetching' })).toBeInTheDocument();
    rerender(<Loading />);
    expect(screen.getByRole('progressbar', { name: 'Loading…' })).toBeInTheDocument();
    rerender(<Loading msg="Counting" />);
    expect(screen.getByRole('progressbar', { name: 'Counting' })).toHaveTextContent('Counting');
    expect(screen.getByRole('progressbar').outerHTML).not.toContain('animate-');
  });
  test('ProgressBar shows value and width', () => {
    const { rerender, container } = render(<ProgressBar label="Counting" value={12} max={50} className="p" />);
    const bar = screen.getByRole('progressbar', { name: 'Counting' });
    expect(bar).toHaveAttribute('aria-valuenow', '12');
    expect(bar).toHaveAttribute('aria-valuemax', '50');
    expect(container.querySelector('[style*="width: 24%"]')).toBeInTheDocument();
    rerender(<ProgressBar label="Counting" value={50} valueLabel="all done" />);
    expect(screen.getByText('all done')).toBeInTheDocument();
  });
  test('ProgressBar is square, a mark fill on a border track, with no animation', () => {
    const { container } = render(<ProgressBar label="Counting" value={25} />);
    const fill = container.querySelector('[style*="width: 25%"]')!;
    expect(fill).toHaveClass('bg-mark');
    expect(fill.parentElement).toHaveClass('h-2', 'bg-line');
    expect(container.innerHTML).not.toMatch(/rounded|transition/);
  });
});

describe('SegmentedControl', () => {
  test('picks an option by click and keyboard', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const Wrapper = () => {
      const [v, setV] = useState<'a' | 'b' | 'c'>('a');
      return (
        <SegmentedControl
          aria-label="Split"
          className="seg"
          options={[['a', 'All'], ['b', 'Yes'], ['c', 'No']]}
          value={v}
          onChange={(k) => {
            onChange(k);
            setV(k);
          }}
        />
      );
    };
    render(<Wrapper />);
    const group = screen.getByRole('radiogroup', { name: 'Split' });
    expect(group).not.toHaveClass('rounded-control');
    expect(within(group).getByRole('radio', { name: 'All' })).toHaveClass('min-h-11', 'data-selected:font-bold', 'data-selected:border-b-accent', 'data-hovered:underline');
    expect(within(group).getByRole('radio', { name: 'All' })).toBeChecked();
    await user.click(within(group).getByRole('radio', { name: 'Yes' }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(within(group).getByRole('radio', { name: 'Yes' })).toBeChecked();
    // One option stays selected: pressing it again doesn't deselect.
    await user.click(within(group).getByRole('radio', { name: 'Yes' }));
    expect(within(group).getByRole('radio', { name: 'Yes' })).toBeChecked();
    await user.keyboard('{ArrowRight}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('c');
  });
});

describe('Select and ComboBox', () => {
  const options = [
    { id: '', label: 'All' },
    { id: 'hr', label: 'House' },
    { id: 's', label: 'Senate', disabled: true },
  ];
  test('Select: "" is a valid id, disabled option, onChange', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = render(<Select label="Chamber" options={options} value="" onChange={onChange} />);
    const trigger = screen.getByRole('button', { name: /Chamber/ });
    expect(trigger).toHaveTextContent('All');
    await user.click(trigger);
    const list = await screen.findByRole('listbox');
    expect(within(list).getByRole('option', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
    expect(within(list).getByRole('option', { name: 'Senate' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(within(list).getByRole('option', { name: 'House' }));
    expect(onChange).toHaveBeenCalledWith('hr');
    rerender(<Select label="Chamber" options={options} value="hr" onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: /Chamber/ }));
    await user.click(await screen.findByRole('option', { name: 'All' }));
    expect(onChange).toHaveBeenLastCalledWith('');
  });
  test('Select: 48px trigger, 44px options, the selected one bold with a bar and no check mark', async () => {
    const user = userEvent.setup();
    render(<Select label="Chamber" options={options} value="hr" onChange={jest.fn()} />);
    const trigger = screen.getByRole('button', { name: /Chamber/ });
    expect(trigger).toHaveClass('min-h-12', 'px-3', 'rounded-none', 'border-line-strong', 'data-disabled:border-dashed');
    expect(trigger.className).not.toMatch(/opacity/);
    expect(screen.getByText('Chamber', { selector: 'label, label *, span' })).not.toHaveClass('uppercase');
    await user.click(trigger);
    const selected = await screen.findByRole('option', { name: 'House' });
    expect(selected).toHaveClass('min-h-11', 'data-selected:font-bold', 'data-selected:shadow-[inset_3px_0_0_var(--accent)]');
    expect(selected.querySelector('svg')).toBeNull();
    expect(selected).toHaveTextContent(/^House$/);
    const popover = screen.getByRole('listbox').parentElement!;
    expect(popover).toHaveClass('rounded-none', 'border-line-strong');
    expect(popover.className).not.toMatch(/shadow/);
  });
  test('ComboBox: 48px box, no check mark in its list', async () => {
    const user = userEvent.setup();
    render(<ComboBox label="State" options={options} value="hr" onChange={jest.fn()} />);
    const input = screen.getByRole('combobox', { name: /State/ });
    expect(input).toHaveClass('min-h-12');
    await user.click(input);
    const selected = await screen.findByRole('option', { name: 'House' });
    expect(selected).toHaveClass('min-h-11');
    expect(selected.querySelector('svg')).toBeNull();
  });
  test('Select: placeholder with null value, navy tone, disabled, aria-label', () => {
    const { rerender } = render(<Select aria-label="Pick" options={options} value={null} onChange={jest.fn()} placeholder="Choose" tone="navy" className="sel" />);
    const trigger = screen.getByRole('button', { name: /Pick/ });
    expect(trigger).toHaveTextContent('Choose');
    expect(trigger).toHaveClass('bg-navy-field', 'data-focus-visible:outline-on-masthead');
    expect(trigger).not.toHaveClass('data-focus-visible:outline-(color:--focus-ring,var(--accent))');
    rerender(<Select label="Chamber" options={options} value="hr" onChange={jest.fn()} tone="navy" isDisabled />);
    expect(screen.getByRole('button', { name: /Chamber/ })).toBeDisabled();
  });
  test('Select: choosing the selected option is not a change', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Select aria-label="Pick" options={options} value="hr" onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: /Pick/ }));
    await user.click(await screen.findByRole('option', { name: 'House' }));
    expect(onChange).not.toHaveBeenCalled();
  });
  test('ComboBox filters and picks', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = render(<ComboBox label="State" options={options} value={null} onChange={onChange} placeholder="Any" className="cb" />);
    const input = screen.getByRole('combobox', { name: /State/ });
    expect(input).toHaveAttribute('placeholder', 'Any');
    await user.click(input);
    await user.type(input, 'Hou');
    await user.click(await screen.findByRole('option', { name: 'House' }));
    expect(onChange).toHaveBeenCalledWith('hr');
    rerender(<ComboBox aria-label="State" options={options} value="" onChange={onChange} isDisabled />);
    expect(screen.getByRole('combobox', { name: 'State' })).toBeDisabled();
  });
  test('ComboBox says No matches, and picks or restores from the keyboard', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<ComboBox label="State" options={options} value="" onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: /State/ });
    await user.tab();
    await user.clear(input);
    await user.type(input, 'zz');
    expect(await screen.findByText('No matches')).toHaveClass('min-h-11', 'text-muted');
    await user.keyboard('{Enter}');
    expect(screen.queryByText('No matches')).toBeNull();
    expect(input).toHaveValue('All');
    expect(onChange).not.toHaveBeenCalled();
    await user.clear(input);
    await user.type(input, 'zz{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    await user.clear(input);
    await user.type(input, 'hou{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledWith('hr');
  });
});

describe('Tabs', () => {
  test('selects with the keyboard, shows counts, renders only the selected panel', async () => {
    const user = userEvent.setup();
    const onSelectionChange = jest.fn();
    const Wrapper = () => {
      const [k, setK] = useState<string | number>('a');
      return (
        <Tabs
          className="t"
          selectedKey={k}
          onSelectionChange={(key) => {
            onSelectionChange(key);
            setK(key);
          }}
        >
          <TabList aria-label="Bill" className="tl">
            <Tab id="a" count={82}>
              Actions
            </Tab>
            <Tab id="b" className="tb">
              Text
            </Tab>
          </TabList>
          <TabPanel id="a" className="tp">
            Panel A
          </TabPanel>
          <TabPanel id="b">Panel B</TabPanel>
        </Tabs>
      );
    };
    render(<Wrapper />);
    expect(screen.getByRole('tab', { name: 'Actions, 82' })).toHaveTextContent('Actions, 82');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel A');
    expect(screen.queryByText('Panel B')).toBeNull();
    await user.tab();
    await user.keyboard('{ArrowRight}');
    expect(onSelectionChange).toHaveBeenCalledWith('b');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Panel B');
    expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Tabs look and scrolling', () => {
  const demo = (selected: string, disabled: string[] = []) => (
    <Tabs selectedKey={selected} disabledKeys={disabled}>
      <TabList aria-label="Bill">
        <Tab id="a" count={1234}>
          Actions
        </Tab>
        <Tab id="b" count={57}>
          Cosponsors
        </Tab>
        <Tab id="c" count={0}>
          <b>Votes</b>
        </Tab>
        <Tab id="d" count="9876">
          Text
        </Tab>
      </TabList>
      <TabPanel id={selected}>Panel</TabPanel>
    </Tabs>
  );

  test('counts follow the label after a comma; numbers get separators, strings do not', () => {
    render(demo('a'));
    expect(screen.getByRole('tab', { name: 'Cosponsors, 57' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Actions, 1,234' })).toBeInTheDocument();
    // An element label: the text reads the same, and only its strings are copied for width.
    const votes = screen.getByRole('tab', { name: /Votes/ });
    expect(votes).toHaveTextContent('Votes, 0');
    expect(votes.querySelector('[data-label]')).toHaveAttribute('data-label', ', 0');
    expect(screen.getByRole('tab', { name: 'Text, 9876' })).toBeInTheDocument();
    // The bold copy that holds the width is drawn from this.
    expect(screen.getByRole('tab', { name: 'Actions, 1,234' }).querySelector('[data-label]')).toHaveAttribute('data-label', 'Actions, 1,234');
  });

  test('arrow keys, Home and End move the selection', async () => {
    const user = userEvent.setup();
    render(
      <Tabs>
        <TabList aria-label="Bill">
          <Tab id="a">A</Tab>
          <Tab id="b">B</Tab>
          <Tab id="c">C</Tab>
        </TabList>
      </Tabs>,
    );
    const selected = () => screen.getByRole('tab', { selected: true }).textContent;
    await user.tab();
    await user.keyboard('{End}');
    expect(selected()).toBe('C');
    await user.keyboard('{ArrowLeft}');
    expect(selected()).toBe('B');
    await user.keyboard('{Home}');
    expect(selected()).toBe('A');
    await user.keyboard('{ArrowRight}');
    expect(selected()).toBe('B');
  });

  test('the look: gap, strong line, hidden scrollbar, bold with a bar, muted when disabled, inset ring', () => {
    render(demo('a', ['b']));
    expect(screen.getByRole('tablist')).toHaveClass('gap-6', 'overflow-x-auto', '[scrollbar-width:none]', 'shadow-[inset_0_-1px_0_var(--border-strong)]');
    const tab = screen.getByRole('tab', { name: 'Cosponsors, 57' });
    expect(tab).toHaveClass('text-ink', 'data-hovered:underline', 'data-selected:font-bold', 'data-selected:shadow-[inset_0_-3px_0_var(--accent)]', 'data-disabled:text-muted', 'data-focus-visible:-outline-offset-3');
    expect(tab.className).not.toMatch(/opacity|(^| )px-/);
    expect(screen.getByRole('tabpanel')).toHaveClass('data-focus-visible:-outline-offset-3');
  });

  // jsdom lays nothing out: give the strip and its tabs their boxes.
  const layout = (tabs: Record<string, [number, number]>) =>
    jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const [left, right] = tabs[this.getAttribute('data-key') ?? ''] ?? [0, 100];
      return { left, right } as DOMRect;
    });

  test('the strip scrolls sideways to the selected tab, either way, and not when it shows', () => {
    const rect = layout({ a: [-50, 10], b: [20, 60], d: [150, 190] });
    const { rerender } = render(demo('d'));
    const strip = screen.getByRole('tablist');
    expect(strip.scrollLeft).toBe(90);
    rerender(demo('b'));
    expect(strip.scrollLeft).toBe(90);
    rerender(demo('a'));
    expect(strip.scrollLeft).toBe(40);
    rect.mockRestore();
  });

  test('a TabList class is kept', () => {
    render(
      <Tabs>
        <TabList aria-label="x" className="mine">
          <Tab id="a">A</Tab>
        </TabList>
      </Tabs>,
    );
    expect(screen.getByRole('tablist')).toHaveClass('mine', 'gap-6');
  });
});

describe('TextField and SearchField', () => {
  test('TextField: label, description, typing', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    const { rerender } = render(<TextField label="Bill" description="e.g. HR 1" placeholder="hr1" size={8} onChange={onChange} className="tf" inputClassName="in" />);
    const input = screen.getByRole('textbox', { name: 'Bill' });
    expect(input).toHaveAccessibleDescription('e.g. HR 1');
    expect(input).toHaveClass('in');
    await user.type(input, 'ab');
    expect(onChange).toHaveBeenLastCalledWith('ab');
    rerender(<TextField aria-label="Plain" />);
    expect(screen.getByRole('textbox', { name: 'Plain' })).toBeInTheDocument();
  });
  test('SearchField: clear button and Escape, navy tone, description', async () => {
    const user = userEvent.setup();
    const onClear = jest.fn();
    const { rerender } = render(<SearchField label="Search" description="Find" placeholder="q" size={10} onClear={onClear} className="sf" inputClassName="in" />);
    const input = screen.getByRole('searchbox', { name: 'Search' });
    expect(input).toHaveAccessibleDescription('Find');
    await user.type(input, 'tax');
    expect(input).toHaveClass('min-h-12');
    const clear = screen.getByRole('button', { name: 'Clear' });
    expect(clear).toHaveTextContent(/^Clear$/);
    expect(clear.querySelector('svg')).toBeNull();
    await user.click(clear);
    expect(input).toHaveValue('');
    expect(onClear).toHaveBeenCalledTimes(1);
    await user.type(input, 'x{Escape}');
    expect(input).toHaveValue('');
    rerender(<SearchField aria-label="Masthead" tone="navy" label="Nav" />);
    expect(screen.getByRole('searchbox', { name: /Nav/ })).toHaveClass('bg-navy-field', 'data-focused:outline-on-masthead');
    expect(screen.getByRole('searchbox', { name: /Nav/ })).not.toHaveClass('data-focused:outline-(color:--focus-ring,var(--accent))');
    // The clear button is hidden while empty, but keeps the masthead's ring.
    expect(screen.getByRole('button', { name: 'Clear', hidden: true })).toHaveClass('data-focus-visible:outline-on-masthead');
    expect(screen.getByText('Nav')).toHaveClass('text-on-navy-muted');
    rerender(<SearchField aria-label="Plain" />);
    expect(screen.getByRole('searchbox', { name: 'Plain' })).toBeInTheDocument();
  });
});

describe('Tooltip', () => {
  test('shows on keyboard focus and hides with Escape', async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Mark as seen" placement="bottom" delay={0}>
        <Button>Seen</Button>
      </Tooltip>,
    );
    expect(screen.queryByRole('tooltip')).toBeNull();
    await user.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Mark as seen');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
  test('a square masthead bubble with an outline: no arrow, shadow or fade', async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Hint">
        <Button>Seen</Button>
      </Tooltip>,
    );
    await user.tab();
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveClass('bg-masthead', 'text-on-masthead', 'border', 'border-line-strong');
    expect(tip.className).not.toMatch(/shadow|rounded|transition|animate/);
    expect(tip.querySelector('svg')).toBeNull();
  });
  test('defaults: shows on focus', async () => {
    const user = userEvent.setup();
    render(
      <Tooltip content="Hint">
        <Button>Hover</Button>
      </Tooltip>,
    );
    await user.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Hint');
  });
});
