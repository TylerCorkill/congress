import { useLocalSearchParams } from 'expo-router';
import { parseCommunicationRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function SenateCommunicationRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Senate communication" parsed={parseCommunicationRoute('senate-communication', params)} issue="#30" />;
}
