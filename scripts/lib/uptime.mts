type Options = { get?: (url: string) => Promise<Response>; wait?: () => Promise<void> };

/** Pages that fail to answer 200 on all of three attempts, as "<path> <reason>". */
export async function siteFailures(base: string, paths: string[], {
  get = (url) => fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30000), headers: { "User-Agent": "allranks-uptime" } }),
  wait = () => new Promise<void>((done) => setTimeout(done, 20000)),
}: Options = {}): Promise<string[]> {
  const failures: string[] = [];
  for (const path of paths) {
    let reason = "";
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await get(`${base}${path}`);
        await response.body?.cancel();
        reason = response.status === 200 ? "" : `HTTP ${response.status}`;
      } catch (error) {
        reason = (error as Error).message;
      }
      if (!reason) break;
      if (attempt < 3) await wait();
    }
    if (reason) failures.push(`${path} ${reason}`);
  }
  return failures;
}
