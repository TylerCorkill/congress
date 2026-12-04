import { describe, expect, test } from '@jest/globals';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { billListItem, billListItemSparse } from '@congress/test-utils/fixtures/bills';
import { BillItem, BillStage, SponsorLine, SupportersChip } from './bills';

describe('bill pieces', () => {
  test('BillStage shows the stage text', async () => {
    await renderWithStore(<BillStage stage="law" />);
    expect(screen.getByText(/law/i)).toBeTruthy();
    await renderWithStore(<BillStage stage="nonsense" />);
  });

  test('SponsorLine: a member link with a party tag, or plain text', async () => {
    const s = { bioguideId: 'W000779', firstName: 'Ron', lastName: 'Wyden', party: 'D', state: 'OR' };
    const { navigator } = await renderWithStore(<SponsorLine s={s} />);
    await fireEvent.press(screen.getByTestId('sponsor-link'));
    expect(navigator.push).toHaveBeenCalledWith('/member/W000779', undefined);
    await renderWithStore(<SponsorLine s={s} link={false} />);
    expect(screen.queryByTestId('sponsor-link')).toBeNull();
    await renderWithStore(<SponsorLine s={{ bioguideId: 'X000001', lastName: 'Doe', state: 'OH' }} />);
    await renderWithStore(<SponsorLine s={{ fullName: 'Rep. Nobody' }} />);
    expect(screen.queryByTestId('sponsor-link')).toBeNull();
    // no party field, but one in the full name's brackets: the tag still shows
    await renderWithStore(<SponsorLine s={{ fullName: 'Rep. Roe, Jane [R-TX-19]' }} />);
    expect(screen.getByText('R-TX-19')).toBeTruthy();
  });

  test('SupportersChip: counting, unavailable, a count', async () => {
    await renderWithStore(<SupportersChip n={undefined} />);
    expect(screen.getByLabelText('Counting supporters')).toBeTruthy();
    await renderWithStore(<SupportersChip n={null} />);
    expect(screen.getByText('–')).toBeTruthy();
    await renderWithStore(<SupportersChip n={1234} />);
    expect(screen.getByText('1,234')).toBeTruthy();
  });

  test('BillItem: a row with latest action and supporters, or sparse without', async () => {
    const { navigator } = await renderWithStore(<BillItem b={billListItem()} first showSupporters supporters={5} />);
    await fireEvent.press(screen.getByTestId('bill-row'));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('/bill/119/hr/1'), undefined);
    expect(screen.getByText('5')).toBeTruthy();
    await pressInAll(screen, fireEvent as never);
    await renderWithStore(<BillItem b={billListItemSparse()} first={false} />);
    expect(screen.getByText('A bill with little data')).toBeTruthy();
  });
});
