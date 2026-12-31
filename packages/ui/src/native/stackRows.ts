import { createContext } from 'react';

/**
 * A screen's own, lower threshold for stacking its record, action and vote rows (and their
 * loading rows), on top of large text (useLargeText). False everywhere else.
 */
export const StackRows = createContext(false);
