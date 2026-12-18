import Link from "next/link";
import { collectionPath } from "@/lib/seo";

export default function CollectionPagination({ path, page, pages, label }: { path: string; page: number; pages: number; label: string }) {
  if (pages <= 1) return null;
  return <nav className="search-pagination numbered-pagination" aria-label={label}>
    {page > 1 && <Link href={collectionPath(path, page - 1)} prefetch={false} scroll={false}>← Previous</Link>}
    {Array.from({ length: pages }, (_, i) => i + 1).map(n => n === page
      ? <span key={n} aria-current="page" className="pagination-current">{n}</span>
      : <Link key={n} href={collectionPath(path, n)} prefetch={false} scroll={false} aria-label={`Page ${n}`}>{n}</Link>)}
    {page < pages && <Link href={collectionPath(path, page + 1)} prefetch={false} scroll={false}>Next →</Link>}
  </nav>;
}
