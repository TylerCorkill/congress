import type { Metadata } from 'next';
import { Karla, Libre_Caslon_Text } from 'next/font/google';
import { connection } from 'next/server';
import { colors } from '@congress/ui/tokens';
import { Suspense } from 'react';
import './globals.css';
import { Providers } from './providers';
import { Masthead, MastheadFallback } from '@/components/shell/Masthead';
import { DemoBanner, Footer, SectionTabs } from '@/components/shell/Chrome';
import { pageFrame } from '@/components/shell/frame';
import { LegacyHashRedirect } from '@/components/LegacyHashRedirect';
import { TooltipLayer } from '@/components/charts/tooltip';
import type { AnalyticsSettings } from '@/lib/analytics';

// Design system fonts (self-hosted by next/font). tokens.css builds --font-sans and
// --font-serif on these variables.
const sans = Karla({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-karla' });
const serif = Libre_Caslon_Text({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-libre-caslon' });

// The API routes (lib/server) read the same variable: unset and DEMO_KEY are both the demo.
const isDemoKey = () => (process.env.CONGRESS_API_KEY || 'DEMO_KEY') === 'DEMO_KEY';

// Umami is on only when a website ID is set, so other copies of this app send nothing.
function analyticsSettings(): AnalyticsSettings | undefined {
  const websiteId = process.env.UMAMI_WEBSITE_ID?.trim();
  if (!websiteId) return undefined;
  return { websiteId, scriptUrl: process.env.UMAMI_SCRIPT_URL?.trim() || 'https://stats.corkill.io/c.js' };
}

export const metadata: Metadata = {
  title: 'Congress',
  description: 'A reader for congress.gov and senate.gov: bills, members, votes, committees, nominations and the Congressional Record.',
  icons: {
    // The phone app icon's C over one gold line (a double rule blurs at 16px), the same in
    // both themes. The C is the outline of LibreCaslonText_400Regular.ttf's, from
    // @expo-google-fonts/libre-caslon-text: an icon can't load the page's web font.
    icon: `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' fill='${colors.light.masthead}'/>` +
        `<path fill='${colors.light.onMasthead}' d='M8.98 13.61Q8.98 11.11 10 9.15Q11.01 7.19 12.79 6.1Q14.58 5 16.86 5Q18.11 5 19.31 5.34Q20.52 5.69 21.49 6.31L21.57 6.31L22.63 5.22L23.02 5.22L23.02 10.16L22.37 10.16Q22.03 9.11 21.49 8.23Q20.73 7.02 19.71 6.48Q18.69 5.95 17.23 5.95Q14.56 5.95 13.13 7.91Q11.7 9.86 11.7 13.46Q11.7 17.05 13.15 19.04Q14.6 21.03 17.25 21.03Q18.54 21.03 19.57 20.52Q20.61 20 21.29 19.01Q22.11 17.87 22.43 16.15L23.02 16.15L23.02 21.78L22.5 21.78L21.51 20.36Q20.37 21.23 19.24 21.61Q18.11 22 16.77 22Q14.49 22 12.72 20.95Q10.94 19.89 9.96 17.98Q8.98 16.06 8.98 13.61Z'/>` +
        `<path fill='${colors.light.goldRule}' d='M6 24h20v2H6z'/></svg>`,
    )}`,
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read the key and the analytics settings at request time, not build time.
  await connection();
  const demoKey = isDemoKey();
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <Providers config={{ demoKey }} analytics={analyticsSettings()}>
          <LegacyHashRedirect />
          {/* Above the masthead, so the tabs touch both it and a page's title band. */}
          <DemoBanner />
          {/* The masthead and tabs read the URL's search params. */}
          <Suspense fallback={<MastheadFallback />}>
            <Masthead />
            <SectionTabs />
          </Suspense>
          <main className={`flex-1 ${pageFrame}`}>
            {children}
          </main>
          <Footer />
          <TooltipLayer />
        </Providers>
      </body>
    </html>
  );
}
