import { useLocalSearchParams } from 'expo-router';
import { parseSearchParams } from '@congress/core/routeParams';
import { FROM_LINK, SearchLinkNavigator } from '~/navigation';
import { SearchScreen } from '~/screens/SearchScreen';

// /search?q=&congress=
export default function SearchRoute() {
  const params = useLocalSearchParams();
  const p = parseSearchParams(params);
  return (
    <SearchLinkNavigator>
      <SearchScreen key={`${p.q}|${p.congress}|${params[FROM_LINK] ?? ''}`} {...p} />
    </SearchLinkNavigator>
  );
}
