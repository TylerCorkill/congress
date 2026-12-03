import { useLocalSearchParams } from 'expo-router';
import { parseRequirementRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { RequirementScreen } from '~/screens/browse/RecordScreens';

export default function HouseRequirementRoute() {
  const params = useLocalSearchParams();
  const r = parseRequirementRoute(params, params);
  if (!r) return <NotFound />;
  return <RequirementScreen key={r.key} number={r.number} offset={r.offset} />;
}
