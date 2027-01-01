import { useCallback } from 'react';
import { Platform, Pressable, Share } from 'react-native';
import { useGlobalSearchParams, usePathname, useSegments } from 'expo-router';
import { slopFor, MIN_TOUCH } from '@congress/ui/native';
import { API_ORIGIN } from './config';
import { FROM_LINK } from './navigation';
import { Icon } from './symbol';
import { useTheme } from './theme';

// Sharing a page: the app's routes are the website's paths, so the web URL of the page
// on screen is WEB_ORIGIN + its path and query. A link shared from the app opens the
// same page on the web, or in the app where it's installed (universal links / App Links).
//
// Detail screens put the button in their masthead header:
//
//   import { ShareButton } from '~/share';
//   <Stack.Screen options={{ title, headerRight: () => <ShareButton href={billHref(c, type, n)} title={title} /> }} />
//
// `href` is the page's web path (the @congress/core/routes helper the web uses). Without
// it the button shares the current route (useCurrentHref()), which is right as long as the
// screen's own params are what the web URL carries. `shareHref(href, title)` does the
// same from any handler.

/** The website the app's pages live on (EXPO_PUBLIC_WEB_ORIGIN, default the API's origin). */
export const WEB_ORIGIN = (process.env.EXPO_PUBLIC_WEB_ORIGIN || API_ORIGIN).replace(/\/+$/, '');

/** The website URL of an in-app (web) href: webUrl('/bill/119/hr/1'). */
export function webUrl(href: string): string {
  return WEB_ORIGIN + (href.startsWith('/') ? href : `/${href}`);
}

/** Opens the system share sheet for a page's web URL. Resolves false if dismissed or it failed. */
export async function shareHref(href: string, title?: string): Promise<boolean> {
  const url = webUrl(href);
  try {
    // iOS shares `url` as a link (with a preview); Android shares text only.
    const result = await Share.share(
      Platform.OS === 'ios' ? { url, title } : { message: title ? `${title}\n${url}` : url, title },
      { subject: title, dialogTitle: title },
    );
    return result.action === Share.sharedAction;
  } catch {
    return false;
  }
}

/**
 * The web href of the route on screen: its path and its query params (the route's own
 * path params, the [segments], left out). Call it in the screen (not in a header callback
 * that renders elsewhere).
 */
export function useCurrentHref(): string {
  const pathname = usePathname();
  const segments = useSegments() as string[];
  const params = useGlobalSearchParams();
  const pathParams = new Set(segments.map((s) => s.match(/^\[(?:\.\.\.)?(.+)\]$/)?.[1]).filter(Boolean));
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (pathParams.has(k) || k === FROM_LINK || v === undefined) continue;
    for (const one of Array.isArray(v) ? v : [v]) query.append(k, one);
  }
  const qs = query.toString();
  return pathname + (qs ? `?${qs}` : '');
}

/** A header button (masthead header: on-masthead icon) that shares the page's web URL. */
export function ShareButton({ href, title, testID = 'share-button' }: { href?: string; title?: string; testID?: string }) {
  const t = useTheme();
  const current = useCurrentHref();
  const target = href ?? current;
  const onPress = useCallback(() => void shareHref(target, title), [target, title]);
  const size = 22;
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel="Share"
      accessibilityHint="Shares a link to this page on the web"
      hitSlop={slopFor(size)}
      style={({ pressed }) => ({ minWidth: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} tintColor={t.colors.onMasthead} size={size} />
    </Pressable>
  );
}
