import { useLocalSearchParams } from 'expo-router';
import { BandDemo } from '~/dev/BandDemo';
import { NotFound } from '~/RouteStub';

// /dev/band: ScreenScroll with a title band (development builds only). Open
// congress:///(tabs)/(votes)/dev/band; ?title=long, ?status=off, ?refreshing=1.
export default function BandRoute() {
  const { title, status, refreshing } = useLocalSearchParams<{ title?: string; status?: string; refreshing?: string }>();
  if (!__DEV__) return <NotFound />;
  return <BandDemo title={title === 'long' ? 'long' : 'short'} status={status !== 'off'} refreshing={refreshing === '1'} />;
}
