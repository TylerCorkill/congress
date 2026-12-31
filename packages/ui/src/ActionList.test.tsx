import { describe, expect, test } from '@jest/globals';
import { render, screen, within } from '@testing-library/react';
import { ActionList } from './ActionList';

const items = () => screen.getAllByRole('listitem');

describe('ActionList', () => {
  test('an ordered list: date, sentence, official wording, then chamber before meta', () => {
    const { container } = render(
      <ActionList
        className="al"
        actions={[
          { date: 'Dec 11', text: <a href="#v">Passed.</a>, official: 'On passage Passed.', chamber: 'House', meta: <a href="#c">Agriculture</a> },
          { date: 'Dec 9', text: 'Introduced.' },
        ]}
      />,
    );
    expect(container.querySelector('ol')).toHaveClass('al');
    expect(items()[0].textContent).toBe('Dec 11Passed.On passage Passed.House, Agriculture');
    expect(items()[1].textContent).toBe('Dec 9Introduced.');
    expect(within(items()[0]).getAllByRole('link')).toHaveLength(2);
    expect(screen.getByText('On passage Passed.')).toHaveClass('text-small', 'text-muted');
    expect(items()[0]).toHaveClass('border-t', 'tablet:grid-cols-[128px_minmax(0,1fr)]');
  });

  test.each([
    [{ chamber: 'House' }, 'DTHouse'],
    [{ meta: 'Extra' }, 'DTExtra'],
  ])('no stray comma with %o', (extra, text) => {
    render(<ActionList actions={[{ date: 'D', text: 'T', ...extra }]} />);
    expect(items()[0].textContent).toBe(text);
  });

  test('nothing without actions', () => {
    const { container } = render(<ActionList actions={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
