import { useLocalSearchParams } from 'expo-router';
import { parseCollectionRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { CollectionScreen } from '~/screens/browse/BrowseScreens';

export default function CollectionRoute() {
  const params = useLocalSearchParams();
  const r = parseCollectionRoute(params, params);
  if (!r) return <NotFound />;
  return <CollectionScreen key={r.key} colKey={r.colKey} params={r.params} />;
}
