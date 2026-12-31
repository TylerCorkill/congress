import { describe, expect, test } from '@jest/globals';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { billListItem, billListItemSparse } from '@congress/test-utils/fixtures/bills';
import { supportersText, withStatus } from '@congress/core/bills';
import { fmtDate } from '@congress/core/format';
import { BillItem, BillStage, rowLabel, SponsorLine, StatusLine, SupportersChip } from './bills';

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

  test('BillItem: the sentence with its date, read out after number and title', async () => {
    const b = withStatus(billListItem());
    const { navigator } = await renderWithStore(<BillItem b={b} first showSupporters supporters={5} />);
    await fireEvent.press(screen.getByTestId('bill-row'));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('/bill/119/hr/1'), undefined);
    expect(screen.getByText('5')).toBeTruthy();
    // at large text the supporter count moves under the number, not off the row
    expect(screen.getByText('H.R. 1').parent).toHaveStyle({ flexWrap: 'wrap' });
    expect(screen.getByText(new RegExp(b.status!.text))).toBeTruthy();
    expect(screen.getByTestId('bill-row').props.accessibilityLabel).toBe(
      rowLabel([`H.R. 1: ${b.title}`, b.status!.text, supportersText(5), fmtDate(b.latestAction!.actionDate)]),
    );
    expect(screen.queryByText('Became law')).toBeNull();
    await pressInAll(screen, fireEvent as never);
    await renderWithStore(<BillItem b={withStatus(billListItemSparse())} first={false} />);
    expect(screen.getByTestId('bill-row').props.accessibilityLabel).toBe('S. 2: A bill with little data');
  });

  test('BillItem: still counting supporters reads none', async () => {
    await renderWithStore(<BillItem b={withStatus(billListItemSparse())} first showSupporters />);
    expect(screen.getByTestId('bill-row').props.accessibilityLabel).not.toMatch(/supporter/);
  });

  test('StatusLine: our sentence is never cut, official text is; no status, no line', async () => {
    await renderWithStore(<StatusLine status={{ text: 'The House passed it.', plain: true }} lines={2} />);
    expect(screen.getByText('The House passed it.').props.numberOfLines).toBeUndefined();
    await renderWithStore(<StatusLine status={{ text: 'Some official text.', plain: false }} date="2025-07-04" lines={2} />);
    expect(screen.getByText(/Some official text/).props.numberOfLines).toBe(2);
    expect(screen.getByText(fmtDate('2025-07-04'))).toBeTruthy();
    const none = await renderWithStore(<StatusLine status={null} date="2025-07-04" />);
    expect(none.toJSON()).toBeNull();
  });

  test('rowLabel drops empty parts and doubled full stops', () => {
    expect(rowLabel(['A: title.', '', undefined, false, 'It became law.', 'Jul 4'])).toBe('A: title. It became law. Jul 4');
  });
});
