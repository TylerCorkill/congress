import { useLocalSearchParams } from 'expo-router';
import { parseAmendmentRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function AmendmentRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="Amendment" parsed={parseAmendmentRoute(params)} issue="#30" />;
}
