import { useLocalSearchParams } from 'expo-router';
import { parseSearchParams } from '@congress/core/routeParams';
import { SearchScreen } from '~/screens/SearchScreen';

// /search?q=&congress=
export default function SearchRoute() {
  const p = parseSearchParams(useLocalSearchParams());
  // Keyed by the query alone, as the web page is: another Congress keeps what is typed.
  return <SearchScreen key={p.q} {...p} />;
}
