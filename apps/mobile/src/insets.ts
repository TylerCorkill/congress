import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * The left and right safe areas as padding (both 0 in portrait): in landscape they keep
 * content clear of the Dynamic Island and of Android's navigation bar. For a screen's
 * outer container, so its background still reaches the edges.
 */
export function useSideInsets() {
  const { left, right } = useSafeAreaInsets();
  return { paddingLeft: left, paddingRight: right };
}
