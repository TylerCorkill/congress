import { describe, expect, test } from '@jest/globals';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { BillStage, rowLabel } from './bills';

describe('bill pieces', () => {
  test('BillStage shows the stage text', async () => {
    await renderWithStore(<BillStage stage="law" />);
    expect(screen.getByText(/law/i)).toBeTruthy();
    await renderWithStore(<BillStage stage="nonsense" />);
  });

  test('rowLabel drops empty parts and doubled full stops', () => {
    expect(rowLabel(['A: title.', '', undefined, false, 'It became law.', 'Jul 4'])).toBe('A: title. It became law. Jul 4');
  });
});
