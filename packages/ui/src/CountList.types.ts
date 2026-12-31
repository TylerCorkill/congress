// CountList's props on every platform (CountList.tsx / CountList.native.tsx).
export type Count = {
  label: string;
  /** A number is written with commas; a string as given. */
  value: number | string;
};
export type CountListProps = {
  /** In order; 0 is a count. None draws nothing. */
  counts: Count[];
  /** Web only (Tailwind classes). */
  className?: string;
};

export const countText = (value: Count['value']) => (typeof value === 'number' ? value.toLocaleString('en-US') : value);
