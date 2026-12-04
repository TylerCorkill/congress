import { composeRenderProps } from 'react-aria-components';
import { cx } from './cx';

// Class helpers for the React Aria components (client only: this imports React Aria),
// plus the shared class strings from classes.ts.

export * from './classes';
export { cx };

// Prepend base classes to a React Aria className, which may be a render-props function.
export const withBase = <T,>(className: string | ((v: T & { defaultClassName: string | undefined }) => string) | undefined, base: string) =>
  composeRenderProps(className, (c) => cx(base, c));
