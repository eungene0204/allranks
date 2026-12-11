"use client";

import { useState } from "react";
import Link from "next/link";

type Comparison = { id: string; title: string; sourceName: string; sourceUrl?: string; rho: number; count: number; leftTotal: number; rightTotal: number; relation?: string; note?: string;
  position: number; score: number; criteria: { semantic: number; novelty: number; statistical: number; comparability: number; visual: number } };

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
    {comparisons && <div className="correlation-grid">{comparisons.map(({ id: otherId, title, sourceName, sourceUrl, rho, count, leftTotal, rightTotal, relation, note, position, score, criteria }) => {
      const strength = Math.abs(rho) >= 0.7 ? "strong" : Math.abs(rho) >= 0.4 ? "moderate" : "weak";
      return <article className="correlation-card" key={otherId}>
        <h3><Link href={`/ranking/${otherId}`} prefetch={false} data-track="comparison" data-position={position} data-score={score.toFixed(3)} data-c-semantic={criteria.semantic.toFixed(2)} data-c-novelty={criteria.novelty.toFixed(2)} data-c-statistical={criteria.statistical.toFixed(2)} data-c-comparability={criteria.comparability.toFixed(2)} data-c-visual={criteria.visual.toFixed(2)}>{title}</Link></h3>
        <p><strong>ρ = {rho.toFixed(2)} · {count} paired countries/territories</strong></p>
        <p>{Math.abs(rho) < 0.1 ? "Little association in this sample." : `${strength.charAt(0).toUpperCase()}${strength.slice(1)} ${rho > 0 ? "positive" : "negative"} association.`}</p>
        {relation && <p className="comparison-note">Why compare: {relation}.</p>}
        {note && <p className="comparison-note">{note}</p>}
        <p className="comparison-note">Period: {period}. Matched {count}/{leftTotal} entries here and {count}/{rightTotal} in the paired table. {sourceUrl ? <a href={sourceUrl}>Paired source: {sourceName}</a> : `Paired source: ${sourceName}`}.</p>
      </article>;
    })}</div>}
  </div>;
}
