"""Offline integration fixture for the SEO graph auditor."""
import argparse
import csv
import gzip
import importlib.util
import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

spec = importlib.util.spec_from_file_location("seo_audit", Path(__file__).with_name("seo-audit.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)
DOMAIN = "https://allranks.world"

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        status = 200
        content_type = "text/html"
        headers = {}
        paths = ["/", "/ranking/first", "/ranking/second", "/directory/economy/test"]
        if self.path == "/robots.txt":
            body, content_type = "User-agent: *\nAllow: /\n", "text/plain"
        elif self.path == "/sitemap.xml":
            body = f'<sitemapindex><sitemap><loc>{DOMAIN}/sitemaps/pages.xml</loc></sitemap></sitemapindex>'
            content_type = "application/xml"
        elif self.path == "/sitemaps/pages.xml":
            body = "<urlset>"+"".join(f"<url><loc>{DOMAIN}{p}</loc></url>" for p in paths)+"</urlset>"
            content_type = "application/xml"
        elif self.path == "/ranking/redirect":
            status, body = 308, ""
            headers["Location"] = "/ranking/second"
        elif self.path not in paths:
            status, body = 404, "Missing"
        else:
            links = {"/": ["/ranking/first","/directory/economy/test","/ranking/missing","/ranking/redirect"],
                     "/ranking/first": ["/ranking/second"],"/ranking/second": ["/ranking/first"],
                     "/directory/economy/test": ["/ranking/first"]}[self.path]
            body = f'<html><head><title>{self.path}</title><meta name="description" content="Description {self.path}"><link rel="canonical" href="{DOMAIN}{self.path}"></head><body><main><h1>{self.path}</h1><p>Data comparison annual observation and coverage.</p>'
            body += "".join(f'<a href="{link}">{link}</a>' for link in links)
            if self.path.startswith("/ranking/"):
                body += '<table><tr><th>Name</th></tr><tr><td>Value</td></tr></table>'
            body += '</main></body></html>'
        self.send_response(status)
        self.send_header("Content-Type",content_type)
        for key,value in headers.items():
            self.send_header(key,value)
        self.end_headers()
        self.wfile.write(body.encode())

class AuditTest(unittest.TestCase):
    def test_graph_and_csv_cohorts(self):
        server = ThreadingHTTPServer(("127.0.0.1",0),Handler)
        worker = threading.Thread(target=server.serve_forever,daemon=True)
        worker.start()
        try:
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                export = root/"verified.csv"
                export.write_text("URL,Last crawled\n"+DOMAIN+"/ranking/first,2026-12-18\n")
                args = argparse.Namespace(base=f"http://127.0.0.1:{server.server_port}",canonical=DOMAIN,output=str(root/"first"),pagination="all",workers=2,delay=0,gsc=[f"Indexed={export}"],baseline=None)
                audit.run(args)
                summary = json.loads((root/"first/summary.json").read_text())
                self.assertEqual(summary["sitemap_urls"],4)
                self.assertEqual(summary["broken_internal_links"],1)
                self.assertEqual(summary["redirect_internal_links"],1)
                self.assertEqual(summary["orphan_pages"],0)
                self.assertEqual(summary["gsc"]["matched_urls"],1)
                with (root/"first/pages.csv").open() as stream:
                    pages={r["path"]:r for r in csv.DictReader(stream)}
                self.assertEqual(pages["/directory/economy/test"]["category"],"economy")
                baseline=root/"baseline.csv.gz"
                with gzip.open(baseline,"wb") as stream:
                    stream.write((root/"first/pages.csv").read_bytes())
                args.baseline=str(baseline);args.output=str(root/"second")
                audit.run(args)
                summary=json.loads((root/"second/summary.json").read_text())
                self.assertEqual(summary["baseline_common_urls"]["count"],4)
                self.assertEqual(summary["baseline_common_urls"]["removed_sitemap_urls"],[])
                args.reuse_pages=str(baseline);args.reuse_duplicates=str(root/"first/duplicate-content.json");args.recheck=["/ranking/first"];args.output=str(root/"recheck")
                audit.run(args)
                result=json.loads((root/"recheck/summary.json").read_text())
                self.assertEqual(result["audited_urls"],6)
                self.assertEqual(result["broken_internal_links"],1)
                self.assertIn("/ranking/first",result["refreshed_paths"])
        finally:
            server.shutdown()
            server.server_close()
            worker.join()

if __name__ == "__main__":
    unittest.main()
