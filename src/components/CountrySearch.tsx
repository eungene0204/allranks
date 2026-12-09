"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";

export type CountryOption = { code: string; name: string; flag: string; count: number; aliases?: string[] };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * "Explore by country": a search box that opens a country's page (name or alias, "Korea", "USA"), placed above the globe as the
 * heading of that section. Up to 8 matches, names that start with the query first; Enter opens the first one.
 */
export default function CountrySearch({ countries }: { countries: CountryOption[] }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const id = useId();
  const index = useMemo(() => countries.map((c) => ({ c, keys: [c.name, ...(c.aliases ?? []), c.code].map(norm) })), [countries]);
  const query = norm(q);
  const hits = query
    ? index
        .map(({ c, keys }) => ({ c, score: keys.some((k) => k.startsWith(query)) ? 0 : keys.some((k) => k.split(/[\s,()-]+/).some((w) => w.startsWith(query))) ? 1 : keys.some((k) => k.includes(query)) ? 2 : 9 }))
        .filter((x) => x.score < 9)
        .sort((a, b) => a.score - b.score || b.c.count - a.c.count)
        .slice(0, 8)
        .map((x) => x.c)
    : [];
  return (
    <form
      className="country-search"
      role="search"
      onSubmit={(e) => { e.preventDefault(); if (hits[0]) router.push(`/country/${hits[0].code}`); }}
    >
      <label htmlFor={`${id}-q`} className="sr-only">Find a country</label>
      <span className="country-search-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
      </span>
      <input
        id={`${id}-q`}
        type="search"
        placeholder={`Find a country — ${countries.length} with rankings`}
        autoComplete="off"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-controls={`${id}-list`}
        aria-expanded={hits.length > 0}
      />
      {query && (
        <ul id={`${id}-list`} className="country-search-results" aria-label="Matching countries">
          {hits.length ? hits.map((c) => (
            <li key={c.code}><Link href={`/country/${c.code}`} prefetch={false}>
              <span aria-hidden="true">{c.flag}</span> {c.name}<span className="muted">{c.count} rankings</span>
            </Link></li>
          )) : <li className="muted country-search-none">No country matches “{q}”.</li>}
        </ul>
      )}
    </form>
  );
}
