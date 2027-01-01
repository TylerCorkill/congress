import { describe, expect, jest, test } from '@jest/globals';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { RadioGroup } from './RadioGroup';

const options: [string, string][] = [
  ['', 'All 431'],
  ['yes', 'Yes 376'],
  ['no', 'No 43'],
];

function Filter({ initial, onChange }: { initial: string; onChange: (k: string) => void }) {
  const [v, setV] = useState(initial);
  return (
    <>
      <button>before</button>
      <RadioGroup
        label="Show votes"
        className="rg"
        options={options}
        value={v}
        onChange={(k) => {
          onChange(k);
          setV(k);
        }}
      />
    </>
  );
}

const radio = (name: string) => screen.getByRole('radio', { name });

describe('RadioGroup', () => {
  test('the visible label names the group of options', () => {
    render(<Filter initial="yes" onChange={() => {}} />);
    const group = screen.getByRole('radiogroup', { name: 'Show votes' });
    expect(group).toHaveClass('rg');
    expect(screen.getByText('Show votes')).toBeVisible();
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
    expect(radio('Yes 376')).toBeChecked();
  });

  test('Tab enters at the selected option; the arrows move and select', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Filter initial="yes" onChange={onChange} />);
    await user.tab();
    await user.tab();
    expect(radio('Yes 376')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(radio('No 43')).toHaveFocus();
    expect(radio('No 43')).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith('no');
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(radio('All 431')).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  test("'' works as a key: selected, tabbed to and chosen", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Filter initial="" onChange={onChange} />);
    expect(radio('All 431')).toBeChecked();
    await user.tab();
    await user.tab();
    expect(radio('All 431')).toHaveFocus();
    await user.click(radio('Yes 376'));
    await user.click(radio('All 431'));
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(radio('All 431')).toBeChecked();
  });

  test('choosing the selected option again does nothing', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Filter initial="no" onChange={onChange} />);
    await user.click(radio('No 43'));
    expect(onChange).not.toHaveBeenCalled();
  });
});
