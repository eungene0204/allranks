// Is the production site answering? Run by .github/workflows/uptime.yml; exits 1 and lists the failing pages if not.
import { siteFailures } from "./lib/uptime.mts";

const failures = await siteFailures(process.argv[2] ?? "https://allranks.world", ["/", "/robots.txt", "/sitemap.xml", "/ranking/population"]);
for (const line of failures) console.log(line);
if (failures.length) process.exit(1);
console.log("All checked pages answered 200.");
