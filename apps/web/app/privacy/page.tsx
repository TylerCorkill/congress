import type { Metadata } from 'next';
import { PageTitle } from '@congress/ui';
import { PRIVACY_NAME, pageTitle } from '@congress/core/pageTitles';
import { ListPage } from '@/components/page';

// /privacy: what the website and the mobile app send, and to whom. A statement in the
// owner's name: change the words only with approval. The mobile part is also in
// apps/mobile/RELEASE.md (change both together), and a change to the list of analytics
// events changes this page too.

export const metadata: Metadata = { title: pageTitle(PRIVACY_NAME) };

const ISSUES = 'https://github.com/TylerCorkill/congress/issues';
const LIST = 'm-0 flex list-disc flex-col gap-1.5 pl-5';
const H2 = 'm-0 mt-8 font-serif text-section text-balance';
const H3 = 'm-0 mt-4 font-sans text-body-strong';

export default function PrivacyPage() {
  return (
    <ListPage>
      <PageTitle title={PRIVACY_NAME} />
      <div className="flex max-w-[38em] flex-col gap-4 wrap-break-word [&_p]:m-0">
        <p className="text-muted">Last updated: December 31, 2026</p>
        <p>
          Congress is a free website and app made by Tyler Corkill. It has no accounts and no ads. This page says what we count, what we don&apos;t,
          and who else sees a request.
        </p>

        <h2 className={H2}>The website</h2>

        <h3 className={H3}>What we count</h3>
        <p>
          We count visits with Umami, analytics software. We run our own copy, hosted by Vercel with its database at Neon, both in the United States.
          When you open a page, your browser may send it:
        </p>
        <ul className={LIST}>
          <li>
            the page&apos;s address and title. The address can name a bill or a member, such as <code>/bill/119/hr/1</code>. Anything after a{' '}
            <code>?</code> or <code>#</code> is removed first.
          </li>
          <li>the address of the page you came from, with the same parts removed</li>
          <li>your browser&apos;s language and your screen size</li>
        </ul>
        <p>Umami also works out your browser, operating system and type of device.</p>
        <p>The site may also record that you used a feature:</p>
        <ul className={LIST}>
          <li>a search: what kind it was and how it turned out</li>
          <li>a filter: which list and which filter, not what you chose</li>
          <li>a tab or a chart: which one, and whether you opened a chart&apos;s data table</li>
          <li>copying a link</li>
          <li>a link to another site: that site&apos;s name, not the full address</li>
          <li>an error or a rate limit: which kind of data failed to load, and the error code</li>
        </ul>
        <p>Each of these arrives with the same details as a page view, including the page you were on.</p>

        <h3 className={H3}>Your IP address</h3>
        <p>
          Your IP address is used to work out your country, region and city, and Umami stores those. It doesn&apos;t store the address. It also uses
          the address and your browser&apos;s details to make a scrambled visitor ID, so that two page views by one person count as one visitor. The
          ID changes every calendar month.
        </p>

        <h3 className={H3}>What we don&apos;t collect</h3>
        <ul className={LIST}>
          <li>
            The words you search for are never sent to Umami. Our website&apos;s server receives them, as it must to answer the search, and they can
            appear in its logs for a short time.
          </li>
          <li>The site sets no cookies and saves nothing about you in your browser.</li>
        </ul>

        <h3 className={H3}>Do Not Track</h3>
        <p>
          If your browser&apos;s Do Not Track setting is on, your visit isn&apos;t counted. Your browser may still load the counting script from our
          analytics server, but the script sends nothing.
        </p>

        <h3 className={H3}>How long we keep it</h3>
        <p>We keep these counts with no set end date.</p>

        <h3 className={H3}>Who else sees a request</h3>
        <ul className={LIST}>
          <li>
            Our website and our analytics server, both hosted by Vercel, receive your IP address. The website uses it to limit how many requests one
            address can make. It can appear in server logs, which are kept for a short time.
          </li>
          <li>Photos of members load directly from GitHub and congress.gov, which see your IP address.</li>
        </ul>

        <h2 className={H2}>The mobile app</h2>
        <p>
          The Congress app has no analytics, no accounts, no ads and no tracking. To show records, it asks our server, which gets them from
          congress.gov and senate.gov. Each request contains what you are looking up and the app&apos;s version. Our server and its host, Vercel, see
          your IP address. We use it to limit how many requests one address can make. It can appear in server logs, which are kept for a short time.
        </p>
        <p>
          Photos of members load directly from GitHub and congress.gov, and the app checks Expo&apos;s update service for new versions, sending a
          random ID made for your installation. Those services see your IP address. On your device, the app saves a temporary copy of public data,
          that ID and any update it downloads.
        </p>

        <h2 className={H2}>Questions</h2>
        <p>
          Ask on our GitHub issues page: <a href={ISSUES} className="text-accent underline underline-offset-4">{ISSUES}</a>. Issues are public, so leave out anything private.
        </p>
      </div>
    </ListPage>
  );
}
