"use client";

import { useState } from "react";
import Link from "next/link";

type Comparison = { id: string; title: string; sourceName: string; sourceUrl?: string; rho: number; count: number; leftTotal: number; rightTotal: number };

export default function MoreCorrelations({ id, remaining, period }: { id: string; remaining: number; period: string }) {
  const [comparisons, setComparisons] = useState<Comparison[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  async function load() {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch(`/api/ranking-correlations/${encodeURIComponent(id)}`);
      if (!response.ok) throw new Error("Unable to load comparisons");
      setComparisons(await response.json() as Comparison[]);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }
  return <div>
    {!comparisons && <button type="button" onClick={load} disabled={loading}>{loading ? "Loading comparisons…" : `Show ${remaining} more comparisons`}</button>}
    {error && <p role="alert">Comparisons could not be loaded. Please try again.</p>}
    {comparisons && <div className="correlation-grid">{comparisons.map(({ id: otherId, title, sourceName, sourceUrl, rho, count, leftTotal, rightTotal }) => {
      const strength = Math.abs(rho) >= 0.7 ? "strong" : Math.abs(rho) >= 0.4 ? "moderate" : "weak";
      return <article className="correlation-card" key={otherId}>
        <h3><Link href={`/ranking/${otherId}`} prefetch={false}>{title}</Link></h3>
        <p><strong>ρ = {rho.toFixed(2)} · {count} paired countries/territories</strong></p>
        <p>{Math.abs(rho) < 0.1 ? "There is little monotonic association in this sample." : `The sample shows a ${strength} ${rho > 0 ? "positive" : "negative"} association: countries near the top of this ranking tend to appear ${rho > 0 ? "near the top" : "near the bottom"} of the paired ranking.`}</p>
        <p className="comparison-note">Period: {period}. Matched {count}/{leftTotal} entries here and {count}/{rightTotal} in the paired table. {sourceUrl ? <a href={sourceUrl}>Paired source: {sourceName}</a> : `Paired source: ${sourceName}`}.</p>
      </article>;
    })}</div>}
  </div>;
}
