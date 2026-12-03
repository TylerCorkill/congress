import { useLocalSearchParams } from 'expo-router';
import { parseSenateVoteRoute } from '@congress/core/routeParams';
import { NotFound } from '~/RouteStub';
import { SenateVoteScreen } from '~/screens/votes/RollCallScreens';

// /vote/senate/{congress}/{session}/{roll}
export default function SenateVoteRoute() {
  const p = parseSenateVoteRoute(useLocalSearchParams());
  return p ? <SenateVoteScreen key={p.key} congress={p.congress} session={p.session} roll={p.roll} /> : <NotFound />;
}
