import { useLocalSearchParams } from 'expo-router';
import { parseCollectionRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { CollectionScreen } from '~/screens/browse/BrowseScreens';

export default function CollectionRoute() {
  const params = useLocalSearchParams();
  const r = parseCollectionRoute(params, params);
  if (!r) return <NotFound />;
  // Keyed by the collection alone, as the web page is: a filter or a page change keeps the screen,
  // so the rows stay (dimmed) and the filter sheet and charts stay open.
  return <CollectionScreen key={r.colKey} colKey={r.colKey} params={r.params} />;
}
