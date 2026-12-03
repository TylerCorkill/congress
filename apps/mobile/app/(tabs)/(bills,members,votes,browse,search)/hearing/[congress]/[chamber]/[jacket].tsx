import { useLocalSearchParams } from 'expo-router';
import { parseHearingRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { HearingScreen } from '~/screens/browse/CommitteeScreens';

export default function HearingRoute() {
  const params = useLocalSearchParams();
  const r = parseHearingRoute(params);
  if (!r) return <NotFound />;
  return <HearingScreen key={r.key} congress={r.congress} chamber={r.chamber} jacket={r.jacket} />;
}
