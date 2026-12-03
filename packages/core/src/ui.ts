// Plain-data shapes the view-models hand to the apps' render components. Each app draws
// them its own way (apps/web/components/page.tsx on the web).

/** A status tag's tone, the same names as @congress/ui's PillTone. */
export type Tone = 'neutral' | 'passed' | 'president' | 'law' | 'bad';
/** A status tag: its text and tone. */
export type Tag = { label: string; tone?: Tone };

/** A breadcrumb: its text, and where it links (null: the current page). */
export type Crumb = [label: string, href: string | null];

/** An active filter, as a chip that drops it. */
export type Chip = { label: string; href: string };

/** "Linked records" on a detail page: other records it cites, grouped by section. */
export type LinkedItem = { label: string; href?: string | null; external?: boolean };
export type LinkedGroup = { section: string; items: LinkedItem[] };
