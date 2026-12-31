import { createContext } from 'react';

/** Set by DetailLayout while frames sit two across: a Frame then takes a half, or the whole row alone. */
export const FrameCell = createContext(false);

/** Set by DetailLayout for its main column while it has an aside: record rows narrow their columns. */
export const BesideFrames = createContext(false);
