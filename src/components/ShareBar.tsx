"use client";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * One 100% bar: the leader's share against everyone else. The labels ("🇺🇸 United States 43%", "Others 57%") sit inside the
 * segments when they fit and move above the bar when either does not — measured against the real segment widths with a
 * ResizeObserver, so a 5% sliver or a 99% bar on a 320px phone never clips the name or the number. The number is never
 * dropped; the bar is never scaled down. Without JavaScript the labels sit above the bar on phones (CSS) and inside on wider
 * screens.
 */
export default function ShareBar({ lead, share, rest = "Others" }: { lead: string; share: number; rest?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [outside, setOutside] = useState<boolean | undefined>(undefined);
  const pct = Math.round(share * 100);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fits = () => {
      const segs = el.querySelectorAll<HTMLElement>(".share-bar-seg");
      const labels = el.querySelectorAll<HTMLElement>(".share-bar-in");
      let ok = true;
      segs.forEach((seg, i) => {
        const label = labels[i];
        if (!label) return;
        const pad = 24;
        if (label.scrollWidth > seg.clientWidth - pad) ok = false;
      });
      setOutside(!ok);
    };
    fits();
    const ro = new ResizeObserver(fits);
    ro.observe(el);
    return () => ro.disconnect();
  }, [lead, share]);

  return (
    <div ref={root} className="share-bar" data-labels={outside === undefined ? undefined : outside ? "outside" : "inside"}>
      <p className="share-bar-legend" aria-hidden="true">
        <span className="share-bar-key lead"><span>{lead}</span> <b>{pct}%</b></span>
        <span className="share-bar-key rest"><span>{rest}</span> <b>{100 - pct}%</b></span>
      </p>
      <div className="share-bar-track" role="img" aria-label={`${lead} ${pct}%, ${rest.toLowerCase()} ${100 - pct}%`}>
        <span className="share-bar-seg lead" style={{ flexBasis: `${share * 100}%` }}><span className="share-bar-in">{lead} · {pct}%</span></span>
        <span className="share-bar-seg rest"><span className="share-bar-in">{rest} · {100 - pct}%</span></span>
      </div>
    </div>
  );
}
