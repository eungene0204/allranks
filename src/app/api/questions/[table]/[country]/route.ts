import { allRankings, countryInfo } from "@/lib/data";
import { DEFAULT_READER, questionOptions } from "@/lib/question-graph";

// The questions open at one step of a question trail (src/lib/question-graph.ts), each with its answer. `table`: a ranking id or
// a derived table ("calc-…"); `country`: whom the trail is about; `?with=`: the reader's country for "How does … compare?".
const CODE = /^[A-Z]{2}$/;

export async function GET(request: Request, { params }: { params: Promise<{ table: string; country: string }> }) {
  const { table, country } = await params;
  const reader = new URL(request.url).searchParams.get("with") ?? DEFAULT_READER;
  if (!CODE.test(country) || !CODE.test(reader)) return Response.json({ error: "Invalid country code" }, { status: 400 });
  const options = questionOptions(table, country, allRankings(), (c) => countryInfo(c)?.name, reader);
  if (!options.length) return Response.json({ error: "No questions here" }, { status: 404 });
  // Same answer for everyone until the next deployment, which clears the CDN.
  return Response.json(options, { headers: { "Cache-Control": "public, max-age=300", "Vercel-CDN-Cache-Control": "public, s-maxage=86400" } });
}
