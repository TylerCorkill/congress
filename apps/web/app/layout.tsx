import type { Metadata } from 'next';
import { Public_Sans, Source_Serif_4 } from 'next/font/google';
import { connection } from 'next/server';
import { Suspense } from 'react';
import './globals.css';
import { Providers } from './providers';
import { Masthead } from '@/components/shell/Masthead';
import { DemoBanner, Footer, SectionTabs } from '@/components/shell/Chrome';
import { LegacyHashRedirect } from '@/components/LegacyHashRedirect';
import { TooltipLayer } from '@/components/charts/tooltip';
import type { AnalyticsSettings } from '@/lib/analytics';

// Design system fonts (self-hosted by next/font). tokens.css builds --font-sans and
// --font-serif on these variables.
const sans = Public_Sans({ subsets: ['latin'], variable: '--font-public-sans' });
const serif = Source_Serif_4({ subsets: ['latin'], axes: ['opsz'], variable: '--font-source-serif' });

// The API routes (lib/server) read the same variable.
const isDemoKey = () => !process.env.CONGRESS_API_KEY;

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
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%23142d55'/><path d='M6 25h20M8 22h16M9 13v9M13 13v9M19 13v9M23 13v9M7 13h18L16 6z' stroke='%23cda655' stroke-width='2' fill='none' stroke-linejoin='round'/></svg>",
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
          {/* The masthead and tabs read the URL's search params. */}
          <Suspense fallback={<div className="h-16 border-b-3 border-gold-rule bg-navy" />}>
            <Masthead />
            <SectionTabs />
          </Suspense>
          <DemoBanner />
          <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-6 px-4 pt-6 pb-12 md:px-8 md:pt-8" aria-live="polite">
            {children}
          </main>
          <Footer />
          <TooltipLayer />
        </Providers>
      </body>
    </html>
  );
}
