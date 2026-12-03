import { useLocalSearchParams } from 'expo-router';
import { parseBillRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function BillRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Bill" parsed={parseBillRoute(params)} issue="#29" />;
}
