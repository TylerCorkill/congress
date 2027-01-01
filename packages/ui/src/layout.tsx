import type { EmptyProps } from './layout.types';

// "Nothing here" in place of a list. Styled with Tailwind utilities and the theme colors
// from tokens.css; the app's globals.css @source-s this folder.
export type { EmptyProps };

export function Empty({ children, className = '' }: EmptyProps) {
  return <div className={`px-4 py-10 text-center text-muted ${className}`}>{children}</div>;
}
