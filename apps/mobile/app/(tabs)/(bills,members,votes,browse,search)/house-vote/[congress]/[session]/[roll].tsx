import { useLocalSearchParams } from 'expo-router';
import { parseHouseVoteRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { HouseVoteScreen } from '~/screens/votes/RollCallScreens';

// /house-vote/{congress}/{session}/{roll}
export default function HouseVoteRoute() {
  const p = parseHouseVoteRoute(useLocalSearchParams());
  return p ? <HouseVoteScreen key={p.key} congress={p.congress} session={p.session} roll={p.roll} /> : <NotFound />;
}
