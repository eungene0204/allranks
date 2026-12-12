import { allRankings } from "@/lib/data";
import { guessQuiz } from "@/lib/guess-quiz";

// A random "Guess first" quiz from every eligible ranking (src/lib/guess-quiz.ts). `exclude`: comma-separated ranking ids the
// page already answers (the home page's featured story, strip, hook and globe) and the quiz the reader just played.
export function GET(request: Request) {
  const exclude = (new URL(request.url).searchParams.get("exclude") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const quiz = guessQuiz(allRankings(), crypto.randomUUID(), exclude);
  if (!quiz) return Response.json({ error: "no quiz" }, { status: 404 });
  return Response.json(quiz, { headers: { "Cache-Control": "no-store" } });
}
