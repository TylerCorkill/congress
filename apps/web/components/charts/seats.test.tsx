import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { render, renderWithStore, screen, within } from '@congress/test-utils/render';
import { houseVote355Members, senateVote301, voteMember } from '@congress/test-utils/fixtures/senate';
import { seatScene, seatTable } from '@congress/core/charts/seats';
import { partyTotalsOf, type VoteMember } from '@congress/core/votes';
import { SeatChart } from './seats';

// jsdom lays nothing out, and a chart draws nothing without a width.
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')!;
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 640 });
});
afterAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', original);
});

const legend = (container: HTMLElement) => [...container.querySelectorAll('.legend > span')].map((s) => s.textContent);
const circles = () => [...screen.getByRole('img').querySelectorAll('circle')];

describe('SeatChart', () => {
  test.each([
    ['Senate vote 301', senateVote301().members, ['Democrat, no', 'Independent, no', 'Republican, yes', 'Not voting']],
    ['House vote 355', houseVote355Members(), ['Democrat, yes', 'Independent, yes', 'Republican, yes', 'Republican, no', 'Not voting']],
  ])('%s: one circle per member, the shared description and a legend', (_, members: VoteMember[], items) => {
    const { container } = render(<SeatChart members={members} />);
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.getByRole('img')).toHaveAccessibleName(seatScene(partyTotalsOf(members), 640).label);
    expect(circles()).toHaveLength(members.length);
    expect(legend(container)).toEqual(items);
  });

  test('swatches follow the marks: a filled dot, a 3px ring and a small gray dot', () => {
    const { container } = render(<SeatChart members={[voteMember(), voteMember({ party: 'R', vote: 'No' }), voteMember({ vote: 'Present' })]} />);
    const [yes, no, present] = [...container.querySelectorAll<HTMLElement>('.legend i')];
    expect(yes.style.background).toBe('var(--dem)');
    expect(no.style.background).toBe('transparent');
    expect(no.style.boxShadow).toBe('inset 0 0 0 3px var(--rep)');
    expect([present.style.width, present.style.height]).toEqual(['7px', '7px']);
  });

  test('the data table button follows the image and opens by keyboard', async () => {
    const user = userEvent.setup();
    const members = senateVote301().members;
    const { track } = renderWithStore(<SeatChart members={members} />);
    const button = screen.getByRole('button', { name: 'Show data table' });
    expect(screen.getByRole('img').compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard('{Enter}');
    const table = screen.getByRole('table', { name: seatTable(partyTotalsOf(members)).caption });
    expect(within(table).getByRole('row', { name: /Total/ })).toHaveTextContent('Total51463');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(track.mock.calls).toEqual([['chart', { chart: 'vote-seats', action: 'table' }]]);
  });

  test.each([
    ['no members', []],
    ['nobody voting yes or no', [voteMember({ vote: 'Present' }), voteMember({ vote: 'Not Voting' })]],
  ])('%s: nothing at all', (_, members: VoteMember[]) => {
    const { container } = render(<SeatChart members={members} />);
    expect(container).toBeEmptyDOMElement();
  });
});
