import { useLocalSearchParams } from 'expo-router';
import { parseCommunicationRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function HouseCommunicationRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="House communication" parsed={parseCommunicationRoute('house-communication', params)} issue="#30" />;
}
