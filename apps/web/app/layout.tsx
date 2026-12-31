import type { Metadata } from 'next';
import { Karla, Libre_Caslon_Text } from 'next/font/google';
import { connection } from 'next/server';
import { Suspense } from 'react';
import './globals.css';
import { Providers } from './providers';
import { Masthead, MastheadFallback } from '@/components/shell/Masthead';
import { DemoBanner, Footer, SectionTabs } from '@/components/shell/Chrome';
import { pageFrame } from '@/components/shell/frame';
import { LegacyHashRedirect } from '@/components/LegacyHashRedirect';
import { TooltipLayer } from '@/components/charts/tooltip';

// Design system fonts (self-hosted by next/font). tokens.css builds --font-sans and
// --font-serif on these variables.
const sans = Karla({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-karla' });
const serif = Libre_Caslon_Text({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--font-libre-caslon' });

// The API routes (lib/server) read the same variable: unset and DEMO_KEY are both the demo.
const isDemoKey = () => (process.env.CONGRESS_API_KEY || 'DEMO_KEY') === 'DEMO_KEY';

export const metadata: Metadata = {
  title: 'Congress',
  description: 'A reader for congress.gov and senate.gov: bills, members, votes, committees, nominations and the Congressional Record.',
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%23142d55'/><path d='M6 25h20M8 22h16M9 13v9M13 13v9M19 13v9M23 13v9M7 13h18L16 6z' stroke='%23cda655' stroke-width='2' fill='none' stroke-linejoin='round'/></svg>",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read the key at request time, not build time.
  await connection();
  const demoKey = isDemoKey();
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable}`}>
      <body>
        <Providers config={{ demoKey }}>
          <LegacyHashRedirect />
          {/* Above the masthead, so the tabs touch both it and a page's title band. */}
          <DemoBanner />
          {/* The masthead and tabs read the URL's search params. */}
          <Suspense fallback={<MastheadFallback />}>
            <Masthead />
            <SectionTabs />
          </Suspense>
          <main className={`flex-1 ${pageFrame}`} aria-live="polite">
            {children}
          </main>
          <Footer />
          <TooltipLayer />
        </Providers>
      </body>
    </html>
  );
}
