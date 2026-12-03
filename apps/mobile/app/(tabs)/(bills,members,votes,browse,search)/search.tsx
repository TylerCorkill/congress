import { useLocalSearchParams } from 'expo-router';
import { parseSearchParams } from '@congress/core/routeParams';
import { SearchScreen } from '~/screens/SearchScreen';

// /search?q=&congress=
export default function SearchRoute() {
  const p = parseSearchParams(useLocalSearchParams());
  return <SearchScreen key={`${p.q}|${p.congress}`} {...p} />;
}
