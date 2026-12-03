import { useLocalSearchParams } from 'expo-router';
import { parseTreatyRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function TreatyPartRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Treaty" parsed={parseTreatyRoute(params)} issue="#30" />;
}
