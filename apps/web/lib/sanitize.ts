import { ALLOWED_ATTRIBUTES, ALLOWED_TAGS } from '@congress/core/sanitize';

// Apply the shared allowlist (@congress/core/sanitize) to CRS summary / treaty HTML.
// Browser-only (uses DOMParser); call it from client components after mount.
export function sanitize(html: string): string {
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node: Element) => {
    for (const child of [...node.children]) {
      walk(child);
      if (!ALLOWED_TAGS.has(child.tagName)) child.replaceWith(...child.childNodes);
      else for (const a of [...child.attributes]) if (!ALLOWED_ATTRIBUTES.has(a.name)) child.removeAttribute(a.name);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}
