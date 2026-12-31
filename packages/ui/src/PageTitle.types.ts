// PageTitle's props on every platform (PageTitle.tsx / PageTitle.native.tsx).
export type PageTitleProps = {
  /** The page's one h1. */
  title: string;
  /** A sentence on what the page holds; left out when empty. */
  intro?: string;
  /** Web only (Tailwind classes). */
  className?: string;
};
