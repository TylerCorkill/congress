import { useLocalSearchParams } from 'expo-router';
import { parseMembersParams } from '@congress/core/routeParams';
import { MembersScreen } from '~/screens/MembersScreen';

// /members?state=&chamber=&party=&current=&congress=&offset=
export default function MembersRoute() {
  const params = useLocalSearchParams();
  return <MembersScreen params={parseMembersParams(params)} />;
}
