import { Text } from '@congress/ui/native';

// PLACEHOLDER, to be replaced by the native rich-text renderer (#30), which applies the
// shared allowlist from @congress/core/sanitize and routes links through apiHref().
// Same props as the web's <SafeHtml>; until then the text is shown without markup.
export function SafeHtml({ html }: { html: string }) {
  const text = html
    .replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return <Text>{text}</Text>;
}
