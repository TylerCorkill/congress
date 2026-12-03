// The allowlist for CRS summary / treaty HTML: only basic formatting tags survive, with
// every attribute removed; any other element is unwrapped (its children kept). Each
// platform walks the markup itself (apps/web/lib/sanitize.ts uses DOMParser; the native
// renderer applies the same rules to its parse tree).

// Upper-case tag names, as the DOM reports them (Element.tagName).
export const ALLOWED_TAGS: ReadonlySet<string> = new Set(['P', 'B', 'STRONG', 'I', 'EM', 'UL', 'OL', 'LI', 'BR', 'H3', 'H4']);

// No attribute is kept on an allowed element (so no links, styles or event handlers).
export const ALLOWED_ATTRIBUTES: ReadonlySet<string> = new Set();

export const isAllowedTag = (tagName: string) => ALLOWED_TAGS.has(tagName.toUpperCase());
