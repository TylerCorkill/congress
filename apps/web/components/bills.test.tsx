import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { BillStage, SponsorLine, SupportersChip } from './bills';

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
