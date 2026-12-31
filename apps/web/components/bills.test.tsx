import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { withStatus } from '@congress/core/bills';
import { BillRow, BillStage, SponsorLine, SupportersChip } from './bills';

describe('BillStage', () => {
  test('shows the stage text', () => {
    render(<BillStage stage="Passed House" />);
    expect(screen.getByText(/Passed House/)).toBeInTheDocument();
  });

  test('an unknown stage still renders', () => {
    render(<BillStage stage="Mystery" />);
    expect(screen.getByText(/Mystery/)).toBeInTheDocument();
  });
});

describe('SponsorLine', () => {
  test('links the name to the member and tags the party', () => {
    render(<SponsorLine s={{ bioguideId: 'W000779', fullName: 'Sen. Wyden, Ron [D-OR]', party: 'D', state: 'OR' }} />);
    expect(screen.getByRole('link', { name: /Wyden/ })).toHaveAttribute('href', '/member/W000779');
    expect(screen.getByText('D-OR')).toBeInTheDocument();
  });

  test('a party-less sponsor is tagged from the bracket in the full name', () => {
    render(<SponsorLine s={{ fullName: 'Rep. Doe, Jane [R-TX-2]' }} />);
    expect(screen.getByText('R-TX-2')).toBeInTheDocument();
  });

  test('without link, bioguide or tag it is plain text', () => {
    const { rerender } = render(<SponsorLine s={{ bioguideId: 'X1', firstName: 'Jane', lastName: 'Doe' }} link={false} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    rerender(<SponsorLine s={{ firstName: 'Jane', lastName: 'Doe' }} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('SupportersChip', () => {
  test('undefined means still counting', () => {
    render(<SupportersChip n={undefined} />);
    expect(screen.getByTitle('Counting supporters…')).toBeInTheDocument();
  });

  test('null is unavailable, a number is formatted with its sentence', () => {
    const { rerender } = render(<SupportersChip n={null} />);
    expect(screen.getByLabelText('Supporter count unavailable')).toHaveTextContent('–');
    rerender(<SupportersChip n={1234} />);
    expect(screen.getByLabelText(/1234 supporters/)).toHaveTextContent('1,234');
  });
});

describe('BillRow', () => {
  const bill = { congress: 119, type: 'HR', number: '1', title: 'A big bill', latestAction: { actionDate: '2025-01-03', text: 'Became Public Law No: 119-1.' } };

  test('links the number and title; after the date, what happened in words', () => {
    const { container } = render(<BillRow b={withStatus(bill)} />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    for (const l of links) expect(l).toHaveAttribute('href', '/bill/119/hr/1');
    expect(container.querySelector('.text-small')).toHaveTextContent('Jan 3, 2025 · It became law.');
    expect(container.querySelector('.text-small')!.className).not.toContain('line-clamp');
    expect(container).not.toHaveTextContent('Public Law');
    expect(container).not.toHaveTextContent('Became law');
    expect(screen.queryByTitle('Counting supporters…')).toBeNull();
  });

  test('official wording stops at three lines', () => {
    const { container } = render(<BillRow b={withStatus({ ...bill, latestAction: { actionDate: '2025-01-03', text: 'Something nobody has worded before.' } })} />);
    expect(container.querySelector('.line-clamp-3')).toHaveTextContent('Something nobody has worded before.');
  });

  test('supporters on request; no status, no line; a sentence without a date', () => {
    const { container, rerender } = render(<BillRow b={withStatus({ ...bill, latestAction: undefined })} showSupporters supporters={3} />);
    expect(screen.getByLabelText(/3 supporters/)).toBeInTheDocument();
    expect(container.querySelector('.mt-\\[3px\\]')).toBeNull();
    rerender(<BillRow b={withStatus({ ...bill, latestAction: undefined, introducedDate: '2025-01-01' })} />);
    expect(container.querySelector('.mt-\\[3px\\]')).toHaveTextContent(/^It was introduced\.$/);
  });
});
