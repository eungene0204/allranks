import type { Source } from "./types";

/**
 * Home pages of the original publishers behind tables we read through Wikipedia. The page then credits the publisher
 * first and names Wikipedia as the table it was compiled from, instead of a "Forbes" label that links to Wikipedia.
 * Keyed by the source name without " (via Wikipedia)"; only publishers whose page answered HTTP 200 when added.
 */
const PUBLISHER_URLS: Array<[RegExp, string]> = [
  [/^Forbes World's Billionaires/, "https://www.forbes.com/billionaires/"],
  [/^Fortune Global 500/, "https://fortune.com/ranking/global500/"],
  [/^TOP500\.org/, "https://www.top500.org/lists/top500/"],
  [/^OICA\b/, "https://www.oica.net/production-statistics/"],
  [/^Council on Tall Buildings and Urban Habitat/, "https://www.skyscrapercenter.com/"],
  [/^Nobel Foundation/, "https://www.nobelprize.org/prizes/lists/all-nobel-prizes/"],
  [/^United Nations, World Urbanization Prospects/, "https://population.un.org/wup/"],
];

const VIA_WIKIPEDIA = /\s*\(via Wikipedia\)\s*$/;

export type SourceCredit = {
  /** Who produced the numbers, e.g. "Forbes World's Billionaires list". */
  publisher: string;
  /** The publisher's own page, when known. */
  publisherUrl?: string;
  /** The intermediate table the rows were read from, when it is not the publisher's own (Wikipedia). */
  via?: { name: string; url?: string };
};

/** Separates the original publisher from the table the rows were actually read from. */
export function sourceCredit(source: Source): SourceCredit {
  if (!VIA_WIKIPEDIA.test(source.name)) return { publisher: source.name, publisherUrl: source.url };
  const publisher = source.name.replace(VIA_WIKIPEDIA, "");
  const publisherUrl = PUBLISHER_URLS.find(([re]) => re.test(publisher))?.[1];
  return { publisher, publisherUrl, via: { name: "Wikipedia", url: source.url } };
}
