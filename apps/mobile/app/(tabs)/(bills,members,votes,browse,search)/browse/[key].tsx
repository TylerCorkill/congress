import { useLocalSearchParams } from 'expo-router';
import { parseCollectionRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function CollectionRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Collection" parsed={parseCollectionRoute(params, params)} issue="#30" />;
}
