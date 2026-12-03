import { useLocalSearchParams } from 'expo-router';
import { parseNominationRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { NominationScreen } from '~/screens/browse/SenateScreens';

export default function NominationRoute() {
  const params = useLocalSearchParams();
  const r = parseNominationRoute(params);
  if (!r) return <NotFound />;
  return <NominationScreen key={r.key} congress={r.congress} id={r.id} />;
}
