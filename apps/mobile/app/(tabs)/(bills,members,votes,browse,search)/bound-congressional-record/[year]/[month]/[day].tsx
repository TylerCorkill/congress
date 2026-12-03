import { useLocalSearchParams } from 'expo-router';
import { parseBoundRecordRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function BoundRecordRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Bound Congressional Record" parsed={parseBoundRecordRoute(params)} issue="#30" />;
}
