// The party a name or code means, for its colour: 'Democratic' and 'D' are D, anything
// that is neither D nor R is I.
export type PartyKey = 'D' | 'R' | 'I';
export const partyOf = (p: unknown): PartyKey => {
  const s = String(p || '').charAt(0).toUpperCase();
  return s === 'D' || s === 'R' ? s : 'I';
};
