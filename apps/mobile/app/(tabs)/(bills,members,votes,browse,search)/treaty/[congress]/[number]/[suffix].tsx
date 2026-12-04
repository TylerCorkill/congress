import { useLocalSearchParams } from 'expo-router';
import { parseTreatyRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { TreatyScreen } from '~/screens/browse/SenateScreens';

export default function TreatyPartRoute() {
  const params = useLocalSearchParams();
  const r = parseTreatyRoute(params);
  if (!r) return <NotFound />;
  return <TreatyScreen key={r.key} congress={r.congress} number={r.number} suffix={r.suffix} />;
}
