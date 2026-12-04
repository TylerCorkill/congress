// Read Next.js searchParams (string | string[] | undefined) as plain values.
export type SearchParams = Record<string, string | string[] | undefined>;

export const str = (sp: SearchParams, k: string) => {
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v) ?? '';
};
export const num = (sp: SearchParams, k: string, fallback = 0) => {
  const n = Number(str(sp, k));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

// Route segments end up in API paths and links; IDs are only ever letters,
// digits and dashes.
export const validId = (...parts: string[]) => parts.every((p) => /^[A-Za-z0-9-]+$/.test(p));
