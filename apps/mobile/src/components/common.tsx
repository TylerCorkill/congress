import { useMemo } from 'react';
import { View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { safeUrl, uniqBy } from '@congress/core/format';
import { toError } from '@congress/core/fetching';
import { Button, ErrorBox as ErrorMessage } from '@congress/ui';

// Native counterparts of the small app-aware pieces in apps/web/components/ui.tsx.
// Shared by every screen (bills/members/votes and browse); keep them in step with the web.

// A failed request (RTK Query error, thrown Error, ...), in place of the content.
export const ErrorBox = ({ error }: { error: unknown }) => <ErrorMessage>{toError(error).message}</ErrorMessage>;

// Public-domain member photos from the @unitedstates project, keyed by Bioguide ID.
export const photoUrl = (bioguideId?: string) => (bioguideId ? `https://unitedstates.github.io/images/congress/225x275/${bioguideId}.jpg` : undefined);

// Opens an external URL (congress.gov text, PDFs) in the in-app browser sheet.
export function openExternal(url: string | undefined) {
  const safe = safeUrl(url);
  if (safe) void WebBrowser.openBrowserAsync(safe);
}

// External document links: [{type|format|name|label, url}].
export function ExtLinks({ list = [] }: { list?: { url?: string; type?: string; format?: string; name?: string; label?: string }[] }) {
  const links = useMemo(
    () =>
      uniqBy(
        list.filter((f) => safeUrl(f.url)),
        (f) => f.url,
      ),
    [list],
  );
  if (!links.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {links.map((f) => (
        <Button key={f.url} onPress={() => openExternal(f.url)} accessibilityHint="Opens in the browser">
          {`${f.label || f.type || f.format || f.name || 'Link'} ↗\uFE0E`}
        </Button>
      ))}
    </View>
  );
}
