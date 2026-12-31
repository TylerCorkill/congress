import type { ReactNode } from 'react';

// RecordHero props on every platform (RecordHero.tsx / RecordHero.native.tsx).

export type RecordHeroProps = {
  /** The citation: a plain line above the title ("House vote 355"). Left out when the title says it. */
  number?: string;
  /** The page's h1. */
  title: string;
  /** One sentence saying where the record stands. */
  status?: string;
  /** Controls under the status (secondary buttons). */
  actions?: ReactNode;
};

/** The type token of a record title: long titles step down so the band stays short. */
export const heroTitleSize = (title: string) => (title.length <= 48 ? 'display' : title.length <= 95 ? 'displayMd' : 'displaySm');

/** Whether there are controls to draw: false, null and empty lists leave no row behind. */
export const hasActions = (actions: ReactNode) => (Array.isArray(actions) ? actions.some(Boolean) : !!actions);
