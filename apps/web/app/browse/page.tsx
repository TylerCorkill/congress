import type { Metadata } from 'next';
import { HubView } from '@/components/browse/BrowseViews';
import { HUB_NAME, pageTitle } from '@congress/core/pageTitles';

export const metadata: Metadata = { title: pageTitle(HUB_NAME) };

export default function BrowsePage() {
  return <HubView />;
}
