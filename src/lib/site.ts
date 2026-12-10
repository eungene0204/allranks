/** Deployment settings read from the environment, so no account IDs or addresses live in the repository. */

/** Public AdSense ownership identifier, also served in /ads.txt. Advertising scripts are paused; "off" removes the identifier. */
const PUBLISHER = process.env.NEXT_PUBLIC_ADSENSE_CLIENT || "ca-pub-8335444243080631";
export const ADSENSE_CLIENT = /^ca-pub-\d+$/.test(PUBLISHER) ? PUBLISHER : undefined;

/** Public contact address shown on the About and Privacy pages. The environment variable overrides the default. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "allworldranks@gmail.com";

/** Official X (Twitter) account. Used for twitter:site, Organization sameAs and the Follow block. */
export const X_HANDLE = "allRanksx";
export const X_URL = `https://x.com/${X_HANDLE}`;

/** Home page <title>. scripts/seo-check.mts reads this constant, so copy changes cannot break CI. */
export const HOME_TITLE = "See the world through its rankings – AllRanks";

/** Canonical site address (sitemap, metadata). The environment variable overrides the default. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://allranks.world").replace(/\/+$/, "");

/** Byline on ranking pages and in their JSON-LD `author`: the desk that compiles and checks them (see /editorial-policy). */
export const EDITORIAL_BYLINE = "AllRanks Data Desk";

/** Newsletter sign-up form endpoint (e.g. a Buttondown or Beehiiv embed URL that accepts an `email` field). Unset hides the form. */
export const NEWSLETTER_URL = /^https:\/\//.test(process.env.NEXT_PUBLIC_NEWSLETTER_URL ?? "") ? process.env.NEXT_PUBLIC_NEWSLETTER_URL : undefined;
