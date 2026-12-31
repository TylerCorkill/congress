// CountList's props on every platform (CountList.tsx / CountList.native.tsx).
export type CountValue = number | string;
export type Count = {
  label: string;
  /** A number is written with commas; a string as given. Left out: not known, the place stays empty. */
  value?: CountValue;
  /** The whole row opens this page, through the app's router. */
  href?: string;
  testID?: string;
};
export type CountListProps = {
  /** In order; 0 is a count. None draws nothing. With an href on any, the rows are a list of links. */
  counts: Count[];
  /** Web only (Tailwind classes). */
  className?: string;
};

export const countText = (value: CountValue) => (typeof value === 'number' ? value.toLocaleString('en-US') : value);
/** The room a linked row keeps for its count, so that nothing moves when it arrives. */
export const WIDEST_COUNT = '000,000';
/** A linked row's name for a screen reader: "Amendments, 7,308". */
export const countName = ({ label, value }: Count) => (value === undefined ? label : `${label}, ${countText(value)}`);
