import { useLocalSearchParams } from 'expo-router';
import { parseRequirementRoute } from '@congress/core/routeParams';
import { RouteStub } from '~/RouteStub';

export default function RequirementRoute() {
  const params = useLocalSearchParams();
  return <RouteStub title="House requirement" parsed={parseRequirementRoute(params, params)} issue="#30" />;
}
