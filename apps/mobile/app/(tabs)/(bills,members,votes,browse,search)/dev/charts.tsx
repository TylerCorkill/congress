import { useLocalSearchParams } from 'expo-router';
import { ChartGallery } from '~/charts/Gallery';
import { NotFound } from '~/RouteStub';

// /dev/charts: every native chart on live data (development builds only; not a web route,
// not in any tab bar). Open congress:///(tabs)/(browse)/dev/charts, ?only=bill|votes|browse|member|fingerprint.
export default function ChartGalleryRoute() {
  const { only } = useLocalSearchParams<{ only?: string }>();
  if (!__DEV__) return <NotFound />;
  return <ChartGallery only={only} />;
}
