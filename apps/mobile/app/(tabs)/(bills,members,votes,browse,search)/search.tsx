import { useLocalSearchParams } from 'expo-router';
import { parseSearchParams } from '@congress/core/routeParams';
import { FROM_LINK, SearchLinkNavigator } from '~/navigation';
import { SearchScreen } from '~/screens/SearchScreen';

// /search?q=&congress=
export default function SearchRoute() {
  const params = useLocalSearchParams();
  const p = parseSearchParams(params);
  // Keyed by the query, as the web page is (another Congress keeps what is typed), and by
  // the link that brought it, so the same link again opens its record again.
  return (
    <SearchLinkNavigator>
      <SearchScreen key={`${p.q}|${params[FROM_LINK] ?? ''}`} {...p} />
    </SearchLinkNavigator>
  );
}
