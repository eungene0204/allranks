#!/usr/bin/env python3
"""Audit rendered HTML and its directed link graph. Requires lxml, networkx, scikit-learn."""
import argparse
import csv
import gzip
import json
import re
import statistics
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree as ET

import networkx as nx
from lxml import html
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.neighbors import NearestNeighbors

def duplicate_evidence(left, right):
    """Compare original snapshot metadata separately from rendered-text similarity."""
    def values(r):
        key = "name" if r.get("scope") or r.get("multi") or r.get("entityType") else "country"
        pairs = [(item.get(key) or item["name"], item["value"]) for item in r.get("items", [])]
        return dict(pairs) if len({k for k,v in pairs}) == len(pairs) else {}
    a,b = values(left),values(right)
    common = set(a) & set(b)
    def details(r):
        return {"title":r.get("title"),"period":r.get("asOf",r.get("year")),"unit":r.get("unit"),"scope":r.get("scope"),"source":r.get("source",{}).get("url"),"rows":len(r.get("items",[]))}
    comparable = bool(a and b and left.get("scope")==right.get("scope") and left.get("unit")==right.get("unit") and left.get("asOf",left.get("year"))==right.get("asOf",right.get("year")))
    return {"left":details(left),"right":details(right),"shared_observations":len(common),"same_period_scope_unit":comparable,
            "identical_stored_values_and_coverage":comparable and a==b,
            "same_source_url":bool(left.get("source",{}).get("url")) and left.get("source",{}).get("url")==right.get("source",{}).get("url")}

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def run(args):
    csv.field_size_limit(sys.maxsize)
    base = args.base.rstrip("/")
    canonical = args.canonical.rstrip("/")
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)
    rankings = {}
    for file in Path("data/rankings").glob("*.json"):
        ranking = json.loads(file.read_text())
        rankings[ranking["id"]] = ranking
    def fetch_once(path):
        start = time.monotonic()
        try:
            request = Request(base + path, headers={"User-Agent": "AllRanks-SEO-Audit/1.0"})
            try:
                response = build_opener(NoRedirect()).open(request, timeout=90)
            except HTTPError as error:
                response = error
            with response:
                body = response.read()
                return response.code, {k.lower(): v for k,v in response.headers.items()}, body, round((time.monotonic()-start)*1000)
        except Exception as error:
            return 0, {"error": str(error)}, b"", round((time.monotonic()-start)*1000)

    def fetch(path):
        status, headers, body, elapsed = fetch_once(path)
        if status not in (0, 429, 500, 502, 503, 504):
            return status, headers, body, elapsed
        retry_after = headers.get("retry-after", "1")
        # Do not retry a rate limit that asks us to wait longer than this audit can.
        if status == 429 and (not retry_after.isdigit() or int(retry_after) > 60):
            return status, headers, body, elapsed
        time.sleep(max(1, int(retry_after)) if retry_after.isdigit() and int(retry_after)<=60 else 1)
        final_status, final_headers, final_body, final_elapsed = fetch_once(path)
        final_headers["initial_status"] = str(status)
        final_headers["initial_error"] = headers.get("error", "")
        return final_status, final_headers, final_body, final_elapsed

    def local_path(url, origin=canonical):
        parsed = urlsplit(urljoin(origin, url))
        if parsed.netloc not in (urlsplit(canonical).netloc, urlsplit(base).netloc):
            return None
        return urlunsplit(("", "", parsed.path or "/", parsed.query, ""))

    sitemap = {}
    seen_xml = set()
    def read_sitemap(path):
        if path in seen_xml:
            return
        seen_xml.add(path)
        status, _, body, _ = fetch(path)
        if status != 200:
            raise RuntimeError(f"Sitemap {path}: {status}")
        root = ET.fromstring(body)
        if root.tag.endswith("sitemapindex"):
            for loc in root.findall(".//{*}loc"):
                read_sitemap(local_path(loc.text))
        else:
            for entry in root.findall("{*}url"):
                path = local_path(entry.findtext("{*}loc"))
                if path is None or path in sitemap:
                    raise ValueError(f"Invalid or duplicate sitemap entry: {path}")
                sitemap[path] = entry.findtext("{*}lastmod")
    read_sitemap("/sitemap.xml")
    robots_status, _, robots_body, _ = fetch("/robots.txt")
    robots = RobotFileParser()
    robots.parse(robots_body.decode(errors="replace").splitlines())
    robots_blocked = [path for path in sitemap if not robots.can_fetch("Googlebot", canonical+path)] if robots_status==200 else []

    def page_type(path):
        return path.split("?")[0].strip("/").split("/")[0] or "home"
    def inspect(path):
        status, headers, body, elapsed = fetch(path)
        metadata = {"url": canonical + path, "path": path, "page_type": page_type(path), "category": "",
                    "http_status": status, "milliseconds": elapsed, "bytes": len(body),
                    "canonical": "", "canonical_count": 0, "title": "", "description": "", "h1_count": 0,
                    "indexable": False, "sitemap": path in sitemap, "lastmod": sitemap.get(path),
                    "outgoing": [], "redirect": headers.get("location", ""), "body": "", "table_rows": 0,
                    "robots": headers.get("x-robots-tag", ""), "error": headers.get("error", ""), "resource_urls": [], "soft_404_candidate": False, "nofollow_links": [], "initial_status": headers.get("initial_status",""), "initial_error": headers.get("initial_error","")}
        if metadata["page_type"] == "ranking":
            metadata["category"] = rankings.get(path.split("/")[-1], {}).get("category", "")
        elif metadata["page_type"] == "category":
            metadata["category"] = path.split("/")[-1].split("?")[0]
        elif metadata["page_type"] == "directory" and len(urlsplit(path).path.split("/")) > 3:
            metadata["category"] = urlsplit(path).path.split("/")[2]
        if status != 200 or "text/html" not in headers.get("content-type", ""):
            return metadata
        try:
            doc = html.fromstring(body)
        except (ValueError, TypeError):
            return metadata
        links = doc.xpath("//head/link[@rel='canonical']/@href")
        metadata["canonical_count"] = len(links)
        metadata["canonical"] = links[0] if links else ""
        metadata["title"] = doc.xpath("string(//head/title)").strip()
        metadata["description"] = doc.xpath("string(//head/meta[@name='description']/@content)")
        metadata["robots"] += " ".join(doc.xpath("//meta[@name='robots' or @name='googlebot']/@content"))
        metadata["h1_count"] = len(doc.xpath("//h1"))
        metadata["indexable"] = "noindex" not in metadata["robots"].lower() and bool(metadata["title"] and metadata["h1_count"])
        metadata["table_rows"] = len(doc.xpath("//table//tr"))
        metadata["resource_urls"] = sorted({target for href in doc.xpath("//script[@src]/@src | //link[@rel='stylesheet']/@href") if (target:=local_path(href,canonical+path)) is not None})
        metadata["soft_404_candidate"] = not metadata["h1_count"] or not doc.xpath("//main") or bool(re.search(r"^404(?:\b|:)|page not found", metadata["title"], re.I))
        metadata["nofollow_links"] = sorted({target for href in doc.xpath("//a[contains(concat(' ',normalize-space(@rel),' '),' nofollow ')]/@href") if (target:=local_path(href,canonical+path)) is not None})
        metadata["outgoing"] = sorted({target for href in doc.xpath("//a[@href]/@href")
                                       if not href.startswith(("#", "mailto:", "tel:", "javascript:"))
                                       and (target := local_path(href, canonical + path)) is not None
                                       and target != path})
        main = doc.xpath("//main")
        if main:
            for element in main[0].xpath(".//script|.//style|.//nav|.//svg|.//footer|.//table|.//section[contains(@class,'also-like')]"):
                element.drop_tree()
            metadata["body"] = " ".join(main[0].text_content().split())
        return metadata

    pages = {}
    pending = set(sitemap)
    pending.add("/")
    previous_status = {}
    reuse = getattr(args,"reuse_pages",None)
    if reuse:
        open_csv = gzip.open if reuse.endswith(".gz") else open
        with open_csv(reuse,"rt",encoding="utf-8",newline="") as stream:
            for row in csv.DictReader(stream):
                for field in ("http_status","milliseconds","bytes","canonical_count","h1_count","table_rows"):
                    row[field] = int(row[field])
                for field in ("indexable","sitemap","soft_404_candidate"):
                    row[field] = row[field]=="True"
                for field in ("outgoing","resource_urls","nofollow_links"):
                    row[field] = json.loads(row.get(field) or "[]")
                for field in ("incoming","pagerank","click_depth","in_degree","out_degree","orphan","gsc"):
                    row.pop(field,None)
                row["body"]=""
                row["lastmod"]=sitemap.get(row["path"])
                row["initial_status"]=row.get("initial_status","")
                row["initial_error"]=row.get("initial_error","")
                if row["page_type"]=="directory" and len(urlsplit(row["path"]).path.split("/"))>3:
                    row["category"]=urlsplit(row["path"]).path.split("/")[2]
                pages[row["path"]]=row
        if {path for path,p in pages.items() if p["sitemap"]} != set(sitemap):
            raise ValueError("Reused crawl has a different sitemap; run a full audit")
        pending={path for path,p in pages.items() if p["http_status"]!=200}
        pending.update(getattr(args,"recheck",[]))
        for path in pending:
            if path in pages:
                previous_status[path]=(pages[path]["http_status"],pages[path]["error"])
        print(f"Reusing {len(pages)} measured pages; refreshing {len(pending)}",flush=True)
    while pending:
        paths = sorted(pending)
        batch = set(paths)
        pending.clear()
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            for result in pool.map(inspect, paths):
                path = result["path"]
                if path in previous_status and previous_status[path][0]!=200:
                    result["initial_status"]=str(previous_status[path][0])
                    result["initial_error"]=previous_status[path][1]
                pages[path] = result
                if len(pages) % 100 == 0:
                    print(f"Inspected {len(pages)} pages", flush=True)
                for target in result["outgoing"]:
                    parsed = urlsplit(target)
                    if target in pages or target in batch:
                        continue
                    if re.fullmatch(r"/(?:ranking|country|category|themes|columns|guides|directory)(?:/[^/]+)*", parsed.path):
                        if not parsed.query or re.fullmatch(r"page=[1-9][0-9]*", parsed.query):
                            if args.pagination == "category" and parsed.path.startswith("/country/") and parsed.query:
                                continue
                            pending.add(target)
                    elif not parsed.query and parsed.path not in ("/",) and not parsed.path.startswith(("/api/", "/_next/", "/embed/", "/maps/")) and not re.search(r"\.[a-zA-Z0-9]+$",parsed.path) and not parsed.path.endswith(("/card","/poster","/discoveries/share")):
                        pending.add(target)
                if args.delay:
                    time.sleep(args.delay)
    graph = nx.DiGraph()
    graph.add_nodes_from(pages)
    for path, page in pages.items():
        graph.add_edges_from((path, target) for target in page["outgoing"] if target in pages and target not in page["nofollow_links"])
    depths = nx.single_source_shortest_path_length(graph, "/")
    ranks = nx.pagerank(graph)
    titles, descriptions = defaultdict(list), defaultdict(list)
    for path, page in pages.items():
        page.update(in_degree=graph.in_degree(path), out_degree=graph.out_degree(path),
                    incoming=sorted(graph.predecessors(path)), pagerank=ranks[path],
                    click_depth=depths.get(path), orphan=path != "/" and graph.in_degree(path) == 0)
        if page["indexable"]:
            titles[page["title"]].append(path)
            descriptions[page["description"]].append(path)
    public = [pages[path] for path in sitemap]
    eligible = [p for p in public if p["http_status"] == 200 and p["indexable"]]
    eligible_depths = [p["click_depth"] for p in eligible if p["click_depth"] is not None]
    broken = [{"from": p["path"], "to": target, "status": pages[target]["http_status"]}
              for p in pages.values() for target in p["outgoing"] if target in pages and pages[target]["http_status"] != 200]
    duplicate_titles = {k: v for k, v in titles.items() if len(v) > 1}
    duplicate_descriptions = {k: v for k, v in descriptions.items() if len(v) > 1}
    def canonical_identity(value):
        url=urlsplit(value)
        return url.scheme,url.netloc,url.path or "/",url.query
    indexable_pages = [p for p in pages.values() if p["http_status"]==200 and p["indexable"]]
    canonical_issues = [p["path"] for p in indexable_pages if p["canonical_count"] != 1 or canonical_identity(p["canonical"]) != canonical_identity(p["url"])]
    resources = set(pages["/"]["resource_urls"])
    for p in eligible:
        if p["page_type"] in ("ranking","category","country","directory") and (not reuse or p["path"] in previous_status):
            resources.update(p["resource_urls"])
    # Probe a bounded sample of unique rendering assets without executing JavaScript.
    asset_checks = []
    for resource in sorted(resources)[:60]:
        status, headers, _, elapsed = fetch(resource)
        asset_checks.append({"path":resource,"status":status,"milliseconds":elapsed,"robots_allowed":robots.can_fetch("Googlebot",canonical+resource),"cache_control":headers.get("cache-control","")})
    auxiliary_links = {target for p in pages.values() for target in p["outgoing"] if urlsplit(target).path.endswith(("/card","/poster","/discoveries/share"))}
    nofollow_links = {target for p in pages.values() for target in p["nofollow_links"]}
    summary = {
        "sitemap_urls": len(sitemap), "audited_urls": len(pages), "pagination_scope": args.pagination,
        "reused_pages_csv": reuse, "refreshed_paths": sorted(previous_status),
        "transport_failures": [p["path"] for p in pages.values() if p["http_status"]==0],
        "retried_requests": [{"path":p["path"],"initial_status":p["initial_status"],"error":p["initial_error"],"final_status":p["http_status"]} for p in pages.values() if p["initial_status"]],
        "http_status": dict(Counter(p["http_status"] for p in pages.values())),
        "indexable_audited_urls":len(indexable_pages), "indexable_sitemap_urls": len(eligible), "sitemap_coverage": len(eligible) / len(sitemap),
        "broken_internal_links": sum(x["status"] >= 400 for x in broken),
        "redirect_internal_links": sum(300 <= x["status"] < 400 for x in broken),
        "orphan_pages": sum(p["orphan"] for p in eligible),
        "unreachable_pages": sum(p["click_depth"] is None for p in eligible),
        "average_click_depth": statistics.mean(eligible_depths) if eligible_depths else None,
        "maximum_click_depth": max(eligible_depths, default=None),
        "median_incoming_links": statistics.median(p["in_degree"] for p in eligible) if eligible else None,
        "fewer_than_3_incoming": sum(p["in_degree"] < 3 for p in eligible),
        "depth_greater_than_4": sum(p["click_depth"] is not None and p["click_depth"] > 4 for p in eligible),
        "pagerank": {"minimum": min(ranks.values()), "median": statistics.median(ranks.values()), "maximum": max(ranks.values())},
        "duplicate_titles": duplicate_titles, "duplicate_descriptions": duplicate_descriptions,
        "canonical_issues": canonical_issues,
        "missing_title_description_h1": [p["path"] for p in pages.values() if p["http_status"]==200 and (p["indexable"] or p["sitemap"]) and (not p["title"] or not p["description"] or p["h1_count"] != 1)],
        "ranking_pages_without_table": [p["path"] for p in pages.values() if p["http_status"]==200 and p["page_type"]=="ranking" and p["table_rows"]<2],
        "gsc": None,
        "robots_status": robots_status, "robots_blocked_sitemap_urls": robots_blocked,
        "rendering_assets": asset_checks,
        "soft_404_candidates": [p["path"] for p in pages.values() if p["soft_404_candidate"]],
        "noncanonical_query_links": sorted({target for p in pages.values() for target in p["outgoing"] if "?" in target and not re.fullmatch(r"page=[1-9][0-9]*",urlsplit(target).query) and not target.startswith("/search?") and target not in auxiliary_links}),
        "auxiliary_image_link_count":len(auxiliary_links), "auxiliary_image_nofollow_count":len(auxiliary_links & nofollow_links),
        "orphan_urls": [p["path"] for p in eligible if p["orphan"]],
        "sitemap_unreachable": [p["path"] for p in eligible if p["click_depth"] is None],
        "sitemap_nonindexable": [p["path"] for p in public if not (p["http_status"] == 200 and p["indexable"])],
        "median_response_ms": statistics.median(p["milliseconds"] for p in eligible) if eligible else None,
    }
    # The same projection as the earlier category-only crawl, useful when a full
    # crawl includes thousands of country listing pages that were omitted before.
    if args.pagination == "all":
        limited = graph.subgraph(path for path in graph if not (path.startswith("/country/") and "?page=" in path))
        limited_depths = nx.single_source_shortest_path_length(limited, "/")
        limited_ranks = nx.pagerank(limited)
        limited_eligible = [p["path"] for p in eligible if p["path"] in limited]
        limited_distances = [limited_depths[path] for path in limited_eligible if path in limited_depths]
        summary["category_scope_projection"] = {
            "audited_urls": limited.number_of_nodes(), "sitemap_urls":len(limited_eligible),
            "orphan_pages":sum(path!="/" and limited.in_degree(path)==0 for path in limited_eligible),
            "unreachable_pages":sum(path not in limited_depths for path in limited_eligible),
            "average_click_depth": statistics.mean(limited_distances),
            "maximum_click_depth": max(limited_distances),
            "median_incoming_links": statistics.median(limited.in_degree(path) for path in limited_eligible),
            "fewer_than_3_incoming":sum(limited.in_degree(path)<3 for path in limited_eligible),
            "depth_greater_than_4":sum(depth>4 for depth in limited_distances),
            "pagerank":{"minimum":min(limited_ranks.values()),"median":statistics.median(limited_ranks.values()),"maximum":max(limited_ranks.values())},
        }
    if args.baseline:
        open_baseline = gzip.open if args.baseline.endswith(".gz") else open
        with open_baseline(args.baseline,"rt",encoding="utf-8",newline="") as stream:
            baseline = {row["path"]:row for row in csv.DictReader(stream) if row["sitemap"]=="True"}
        comparable_graph = graph.subgraph(path for path in graph if not (path.startswith("/country/") and "?page=" in path))
        comparable_depth = nx.single_source_shortest_path_length(comparable_graph,"/")
        common_paths = sorted(set(baseline) & set(sitemap))
        depth = [comparable_depth[path] for path in common_paths if path in comparable_depth]
        summary["baseline_common_urls"] = {
            "count":len(common_paths),"added_sitemap_urls":sorted(set(sitemap)-set(baseline)),"removed_sitemap_urls":sorted(set(baseline)-set(sitemap)),
            "before_average_depth":statistics.mean(int(baseline[path]["click_depth"]) for path in common_paths if baseline[path]["click_depth"]!=""),
            "after_average_depth":statistics.mean(depth),"after_maximum_depth":max(depth),
            "before_median_incoming":statistics.median(int(baseline[path]["in_degree"]) for path in common_paths),
            "after_median_incoming":statistics.median(comparable_graph.in_degree(path) for path in common_paths),
            "before_fewer_than_3_incoming":sum(int(baseline[path]["in_degree"])<3 for path in common_paths),
            "after_fewer_than_3_incoming":sum(comparable_graph.in_degree(path)<3 for path in common_paths),
        }
    # Classify redirect chains within the observed graph, including cycles.
    chains = []
    for p in pages.values():
        if not 300 <= p["http_status"] < 400:
            continue
        seen = {p["path"]}
        target = local_path(p["redirect"], canonical+p["path"])
        chain = [p["path"]]
        while target and target in pages:
            chain.append(target)
            if target in seen:
                chains.append({"type":"loop","chain":chain})
                break
            seen.add(target)
            destination = pages[target]
            if not 300 <= destination["http_status"] < 400:
                if len(chain) > 2:
                    chains.append({"type":"chain","chain":chain})
                break
            target = local_path(destination["redirect"],canonical+target)
    summary["redirect_chains"] = chains
    # Report nearest text neighbours as candidates for human review, never automatic removal.
    candidates = [p for p in eligible if p["page_type"] == "ranking" and p["body"]]
    duplicate_content = []
    duplicate_source = getattr(args,"reuse_duplicates",None)
    if duplicate_source:
        for pair in json.loads(Path(duplicate_source).read_text()):
            a=local_path(pair["url"]);b=local_path(pair["other"])
            duplicate_content.append({"url":pair["url"],"other":pair["other"],"cosine":pair["cosine"],
                **duplicate_evidence(rankings.get(a.split("/")[-1],{}),rankings.get(b.split("/")[-1],{}))})
        summary["duplicate_content_source"]=duplicate_source
        summary["duplicate_content_note"]="Previously measured main text; a partial recheck does not recompute whole-corpus similarity."
    elif len(candidates) > 1:
        matrix = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), min_df=2, max_features=50000).fit_transform([p["body"] for p in candidates])
        distances, indices = NearestNeighbors(n_neighbors=2, metric="cosine", algorithm="brute", n_jobs=1).fit(matrix).kneighbors(matrix)
        seen = set()
        for i, (ds, ns) in enumerate(zip(distances, indices)):
            for distance, j in zip(ds, ns):
                pair = tuple(sorted((i, int(j))))
                if i != j and distance <= .15 and pair not in seen:
                    seen.add(pair)
                    left,right=candidates[i],candidates[j]
                    duplicate_content.append({"url":left["url"],"other":right["url"],"cosine":round(1-float(distance),4),
                        **duplicate_evidence(rankings.get(left["path"].split("/")[-1],{}),rankings.get(right["path"].split("/")[-1],{}))})
    for spec in args.gsc:
        status_label, separator, filename = spec.partition("=")
        if not separator:
            filename, status_label = spec, ""
        with open(filename, encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream):
                path = local_path(row.get("URL") or row.get("Page") or row.get("Top pages") or "")
                if path in pages:
                    fields = pages[path].setdefault("gsc", {})
                    fields.update({k: v for k, v in row.items() if k not in ("URL", "Page", "Top pages") and v})
                    if status_label:
                        fields["Indexing status"] = status_label
    if args.gsc:
        summary["gsc"] = {"matched_urls": sum("gsc" in p for p in pages.values()), "source_files": args.gsc}
        cohorts = defaultdict(list)
        for p in eligible:
            status = p.get("gsc", {}).get("Indexing status") or p.get("gsc", {}).get("Status")
            if status:
                cohorts[status].append(p)
        summary["gsc"]["cohorts"] = {status: {"count": len(group), "mean_incoming": statistics.mean(p["in_degree"] for p in group),
            "median_incoming": statistics.median(p["in_degree"] for p in group),
            "mean_depth": statistics.mean([p["click_depth"] for p in group if p["click_depth"] is not None]) if any(p["click_depth"] is not None for p in group) else None,
            "median_pagerank": statistics.median(p["pagerank"] for p in group),
            "by_type": dict(Counter(p["page_type"] for p in group)), "by_category": dict(Counter(p["category"] for p in group))}
            for status, group in cohorts.items()}
        indexed = [p for status,group in cohorts.items() if status.casefold()=="indexed" for p in group]
        unindexed = [p for status,group in cohorts.items() if status.casefold()!="indexed" for p in group]
        if indexed and unindexed:
            for field in ("page_type","category"):
                counts = Counter(p[field] for p in indexed+unindexed)
                indexed_counts = Counter(p[field] for p in indexed)
                summary["gsc"][f"observed_index_rate_by_{field}"] = {key: {"indexed":indexed_counts[key],"matched_labeled_urls":total,"rate":indexed_counts[key]/total} for key,total in counts.items()}
    (output / "summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False))
    (output / "link-issues.json").write_text(json.dumps(broken, indent=2))
    (output / "duplicate-content.json").write_text(json.dumps(duplicate_content, indent=2))
    for page in pages.values():
        page.pop("body")
    columns = list(dict.fromkeys(key for page in pages.values() for key in page))
    with (output / "pages.csv").open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns)
        writer.writeheader()
        writer.writerows({k: json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v for k, v in p.items()} for p in pages.values())
    print(json.dumps({k: v for k, v in summary.items() if not isinstance(v, (dict, list))}, indent=2), flush=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="http://localhost:3219")
    parser.add_argument("--canonical", default="https://allranks.world")
    parser.add_argument("--output", required=True)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--delay", type=float, default=0)
    parser.add_argument("--pagination", choices=("all", "category"), default="all")
    parser.add_argument("--reuse-pages", metavar="PAGES_CSV", help="Reuse a same-sitemap audit and retry unsuccessful pages.")
    parser.add_argument("--recheck", action="append", default=[], metavar="PATH", help="Also refresh a specific path from a reused audit.")
    parser.add_argument("--reuse-duplicates", metavar="JSON", help="Retain the earlier whole-corpus text measurement during a partial recheck.")
    parser.add_argument("--baseline", metavar="PAGES_CSV", help="Compare the same canonical pages with an earlier audit.")
    parser.add_argument("--gsc", action="append", default=[], metavar="[STATUS=]CSV", help="Import URL-level exports; provide the report status when it is absent from the CSV.")
    args = parser.parse_args()
    if urlsplit(args.base).hostname not in ("localhost", "127.0.0.1", "::1"):
        args.workers = min(args.workers, 2)
        args.delay = max(args.delay, .5)
    run(args)
