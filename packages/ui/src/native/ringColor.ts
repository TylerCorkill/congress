import { createContext } from 'react';

/** The focus ring's colour where accent doesn't show (the dark band); null keeps the theme's. */
export const FocusRingColor = createContext<string | null>(null);
