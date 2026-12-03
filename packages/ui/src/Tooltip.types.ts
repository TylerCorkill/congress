import type { ReactElement, ReactNode } from 'react';

// Tooltip props on every platform (Tooltip.tsx: hover and focus, Tooltip.native.tsx:
// long-press). The web takes any React Aria placement; these four work everywhere.
export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export type TooltipCommonProps = {
  content: ReactNode;
  /** The control it describes (a Button, ToggleButton or LinkButton). */
  children: ReactElement;
  placement?: TooltipPlacement;
  /** Web: hover delay in ms. Native: how long a press must last. */
  delay?: number;
};
