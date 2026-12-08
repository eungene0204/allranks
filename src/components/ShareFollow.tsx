import Link from "next/link";
import { canonicalUrl } from "@/lib/seo";
import CopyLinkButton from "./CopyLinkButton";
import { X_HANDLE, X_URL } from "@/lib/site";

const FEEDS = [
  { href: "/feed.xml", label: "New rankings" },
  { href: "/charts/feed.xml", label: "Daily Chart" },
  { href: "/columns/feed.xml", label: "Columns" },
];

/** "Keep following" block: ways to come back without an account. */
export function FollowBlock({ compact = false }: { compact?: boolean }) {
  return <div className={compact ? "follow-block compact" : "follow-block"}>
    <p className="follow-title">Follow AllRanks</p>
    <p className="muted">A new Daily Chart every day, columns on the numbers behind it, and every new ranking — on X or by RSS, in any feed reader.</p>
    <p className="follow-links"><a href={X_URL} target="_blank" rel="noopener me">X · @{X_HANDLE}</a>{FEEDS.map((f) => <a key={f.href} href={f.href}>RSS · {f.label}</a>)}
      <Link href="/charts">Daily Chart archive</Link><Link href="/themes">Themes</Link></p>
  </div>;
}

/** Share row and follow block for the end of an article, guide, theme or ranking. */
export default function ShareFollow({ path, title }: { path: string; title: string }) {
  const url = canonicalUrl(path);
  const u = encodeURIComponent(url), t = encodeURIComponent(title);
  return <aside className="share-follow" aria-label="Share and follow">
    <div className="share-links">
      <p className="follow-title">Share this</p>
      <p className="follow-links">
        <CopyLinkButton url={url} />
        <a href={`https://x.com/intent/post?url=${u}&text=${t}`} target="_blank" rel="noopener noreferrer">X</a>
        <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${u}`} target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a href={`https://www.reddit.com/submit?url=${u}&title=${t}`} target="_blank" rel="noopener noreferrer">Reddit</a>
        <a href={`mailto:?subject=${t}&body=${u}`}>Email</a>
      </p>
    </div>
    <FollowBlock compact />
  </aside>;
}
