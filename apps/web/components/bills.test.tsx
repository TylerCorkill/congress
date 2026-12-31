import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { BillStage } from './bills';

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
