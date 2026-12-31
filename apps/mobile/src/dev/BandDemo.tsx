import { useEffect, useState } from 'react';
import { RecordHero } from '@congress/ui';
import { Text } from '@congress/ui/native';
import { ScreenScroll } from '~/screens/kit';

// A record page's frame with a made-up title band, for checking ScreenScroll's `band` on a
// device until a real screen has one (development builds only: /dev/band).

export const BAND_TITLES = {
  short: 'On Passage',
  long: 'On Motion to Suspend the Rules and Pass, as Amended: To amend title 38, United States Code, to improve health care, benefits and services for veterans',
};

export function BandDemo({ title = 'short', status = true, refreshing: held = false }: { title?: keyof typeof BAND_TITLES; status?: boolean; refreshing?: boolean }) {
  const [refreshing, setRefreshing] = useState(held);
  // A pull spins for a few seconds; `held` keeps spinning until the next pull.
  const [pulls, setPulls] = useState(0);
  useEffect(() => {
    if (!pulls) return;
    const id = setTimeout(() => setRefreshing(false), 3000);
    return () => clearTimeout(id);
  }, [pulls]);
  return (
    <ScreenScroll
      title="House vote 355"
      testID="band-demo"
      band={<RecordHero number="House vote 355" title={BAND_TITLES[title]} status={status ? 'Passed, 219 to 213.' : undefined} />}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        setPulls((n) => n + 1);
      }}
    >
      <Text>Page content, inset from the edges under the full-width band.</Text>
    </ScreenScroll>
  );
}
