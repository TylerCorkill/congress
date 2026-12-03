import { useLocalSearchParams } from 'expo-router';
import { parseNominationRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function NominationRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Nomination" parsed={parseNominationRoute(params)} issue="#30" />;
}
