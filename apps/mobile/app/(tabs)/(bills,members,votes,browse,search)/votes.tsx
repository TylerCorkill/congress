import { useLocalSearchParams } from 'expo-router';
import { parseVotesParams } from '@congress/core/routeParams';
import { VotesScreen } from '~/screens/VotesScreen';

// /votes?chamber=&congress=&session=&result=&sort=&offset=
export default function VotesRoute() {
  const { key: _key, ...params } = parseVotesParams(useLocalSearchParams());
  return <VotesScreen {...params} />;
}
