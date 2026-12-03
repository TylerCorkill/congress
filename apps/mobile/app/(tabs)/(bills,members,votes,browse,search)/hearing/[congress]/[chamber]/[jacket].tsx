import { useLocalSearchParams } from 'expo-router';
import { parseHearingRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function HearingRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Hearing" parsed={parseHearingRoute(params)} issue="#30" />;
}
