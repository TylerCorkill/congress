// Join class names. Its own module, with no React Aria import, so the presentational
// components stay usable in server components.
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
