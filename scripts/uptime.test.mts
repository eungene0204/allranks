import assert from "node:assert/strict";
import { test } from "node:test";
import { siteFailures } from "./lib/uptime.mts";

const reply = (statuses: Record<string, (number | Error)[]>) => {
  const seen: string[] = [];
  const get = async (url: string) => {
    seen.push(url);
    const path = new URL(url).pathname;
    const next = statuses[path]?.length > 1 ? statuses[path].shift()! : statuses[path]?.[0] ?? 200;
    if (next instanceof Error) throw next;
    return new Response("", { status: next });
  };
  return { get, seen };
};
const check = (statuses: Record<string, (number | Error)[]>) => siteFailures("https://example.org", ["/", "/sitemap.xml"], { get: reply(statuses).get, wait: async () => {} });

test("a healthy site has no failures", async () => assert.deepEqual(await check({}), []));

test("a blocked site (HTTP 402) is reported for each page", async () => {
  assert.deepEqual(await check({ "/": [402], "/sitemap.xml": [402] }), ["/ HTTP 402", "/sitemap.xml HTTP 402"]);
});

test("one failed attempt that recovers is not reported", async () => assert.deepEqual(await check({ "/": [503, 200] }), []));

test("a request that never gets a response is reported", async () => {
  assert.deepEqual(await check({ "/": [new Error("timed out")] }), ["/ timed out"]);
});
