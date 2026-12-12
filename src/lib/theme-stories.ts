import { countryInText, possessive } from "./insight-engine.ts";
import { flagEmoji, formatValue, ranked } from "./format.ts";
import type { RankMatrix } from "./theme-content";
import type { StepCompare, ThemeStep } from "./theme-scrolly";
import type { Ranking } from "./types";

// Each theme's own seven steps (FR-179): one line of argument instead of counts of first-ten places, so the tension holds to
// the end. question → expectation met → first twist → second twist → another lens → the reader's country → how the measures
// line up across every country. Which turns a theme takes is editorial; every rank, value and count is read from the tables.
// Each claim is gated (`need`): when one stops holding after a data update, the whole story is dropped and the theme falls back
// to the generic steps (src/lib/theme-scrolly.ts). A conclusion may well be "no clear link": the bars' leans are gated too.
// Pure: recomputed by scripts/insights-check.mts.

type Name = (code: string) => string | undefined;
type Row = RankMatrix["rows"][number];
/** How a bar must sit against the halfway mark for the conclusion's title to hold. */
type Lean = "up" | "flat" | "down" | "not up";
export type ThemeStory = {
  steps: ThemeStep[];
  /** The matrix plus a row for each country a step names that is not among its recurring countries. */
  matrix: RankMatrix;
  /** Names of those added rows. */
  added: string[];
};

class Dropped extends Error {}
const need = (ok: boolean) => { if (!ok) throw new Dropped(); };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b), h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};

/** A share of the upper half this far from one half is a lean; nearer, the two lists say little about each other. */
export const CLEAR_LEAN = 0.1;
const LEANS: Record<Lean, (x: number) => boolean> = {
  up: (x) => x >= 0.5 + CLEAR_LEAN, down: (x) => x <= 0.5 - CLEAR_LEAN, flat: (x) => Math.abs(x - 0.5) < CLEAR_LEAN, "not up": (x) => x < 0.5,
};

/** Of the countries above the median of `base` (among those in both tables), how many are also above the median of `other`. */
export function upperHalf(base: Ranking, other: Ranking): { k: number; n: number } {
  // "Upper" follows each list's own order, so in a list that puts low values first it is the low half.
  const up = (r: Ranking, v: number) => (r.order === "asc" ? -v : v);
  const o = new Map(other.items.map((i) => [i.country, up(other, i.value)]));
  const shared = base.items.flatMap((i) => (i.country && o.has(i.country) ? [{ x: up(base, i.value), y: o.get(i.country)! }] : []));
  const mx = median(shared.map((s) => s.x)), my = median(shared.map((s) => s.y));
  const upper = shared.filter((s) => s.x > mx);
  return { k: upper.filter((s) => s.y > my).length, n: upper.length };
}

/** What a story reads the tables with. Any missing table or country drops the story. */
function reader(m: RankMatrix, name: Name) {
  const column = (id: string) => { const c = m.columns.find((x) => x.ranking.id === id); need(Boolean(c)); return c!; };
  const entry = (id: string, code: string) => { const e = ranked(column(id).ranking).find((x) => x.country === code); need(Boolean(e)); return e!; };
  const rank = (id: string, code: string) => entry(id, code).rank;
  return {
    rank, column,
    n: (id: string) => column(id).n,
    amount: (id: string, code: string) => entry(id, code).value,
    /** "$9.04" */
    val: (id: string, code: string) => formatValue(column(id).ranking, entry(id, code).value),
    /** "#171 of 185" */
    place: (id: string, code: string) => `#${rank(id, code)} of ${column(id).n}`,
    /** 0 at the top of the table, 1 at its end. */
    depth: (id: string, code: string) => rank(id, code) / column(id).n,
    /** The country alone at #1. */
    leader: (id: string) => { const [x, y] = ranked(column(id).ranking); need(Boolean(x.country) && y?.rank !== 1); return x.country!; },
    /** The first `k` countries of a table, when no tie straddles the cut. */
    first: (id: string, k: number) => { const e = ranked(column(id).ranking); need(e[k]?.rank === k + 1 && e.slice(0, k).every((x) => x.country)); return e.slice(0, k).map((x) => x.country!); },
    has: (id: string, code: string) => column(id).ranking.items.some((x) => x.country === code),
    /** Two shares of the same whole, added and printed like the first. */
    sum: (a: string, b: string, code: string) => formatValue(column(a).ranking, entry(a, code).value + entry(b, code).value),
    /** The group on one measure, or on two shares added up. Bars run to 100% for shares, else to the group's highest value. */
    compare: (codes: string[], ids: string[], on: string[], label: string, parts?: string[]): StepCompare => {
      const full = (code: string) => ids.every((id) => column(id).ranking.items.some((x) => x.country === code));
      const called = (code: string) => name(code) ?? code;
      const rows = codes.filter(full).map((code) => ({ code, values: ids.map((id) => entry(id, code).value) }))
        .map((r) => ({ ...r, total: r.values.reduce((x, y) => x + y, 0) })).sort((x, y) => y.total - x.total);
      need(rows.length > 2 && on.every(full));
      const { ranking } = column(ids[0]);
      const max = ranking.suffix.trim() === "%" ? 100 : rows[0].total;
      return { label, parts, missing: codes.filter((c) => !full(c)).map((c) => countryInText(called(c))),
        rows: rows.map((r) => ({ code: r.code, name: called(r.code), flag: flagEmoji(r.code), value: formatValue(ranking, r.total), widths: r.values.map((v) => (v / max) * 100), on: on.includes(r.code) })) };
    },
    period: (id: string) => String(column(id).ranking.asOf ?? column(id).ranking.year),
    c: (code: string) => countryInText(m.rows.find((r) => r.code === code)?.name ?? name(code) ?? code),
    /** The closing step: cols = the base table, then one table per bar. */
    conclusion: (base: string, tables: [string, Lean][], title: string, text: string): ThemeStep => {
      const bars = tables.map(([id, lean]) => {
        const b = upperHalf(column(base).ranking, column(id).ranking);
        need(LEANS[lean](b.k / b.n));
        return { label: column(id).label, ...b };
      });
      return { chapter: "conclusion", rows: [], cols: [base, ...tables.map(([id]) => id)], bars, title, text };
    },
    yours: (cols: string[], title: string, text: string): ThemeStep => ({
      chapter: "reader", rows: [], cols: cols.filter((id) => column(id)), reader: true, title, text, ask: "So is there a pattern across all countries?",
    }),
  };
}
type Reader = ReturnType<typeof reader>;

const HALF = "With no link between the two, about half would be.";
const LIMIT = "It is a tendency, not a rule, and it does not say why.";

function wealth(q: Reader, m: RankMatrix): ThemeStep[] {
  const GDP = "gdp-per-capita", PPP = "gdp-per-capita-ppp", MAC = "big-mac", GAS = "gasoline", INF = "inflation";
  const rich = (code: string) => q.rank(GDP, code) <= 10;
  const lead = q.leader(MAC);
  need(rich(lead) && q.depth(INF, lead) > 0.5);
  // The rich country with the lowest place on gasoline price.
  const second = m.rows.filter((r) => r.code !== lead && (r.ranks[m.columns.findIndex((c) => c.ranking.id === GDP)] ?? 99) <= 10)
    .map((r) => r.code).sort((a, b) => q.depth(GAS, b) - q.depth(GAS, a))[0];
  need(Boolean(second) && q.depth(GAS, second) > 0.5 && q.amount(GAS, lead) > q.amount(GAS, second));
  const before = q.leader(GDP), after = q.leader(PPP);
  need(before !== after);
  // The two countries the reader already knows, when the second lens moves them too.
  const moved = [lead, second].filter((x) => x !== before && x !== after && q.rank(PPP, x) !== q.rank(GDP, x));
  return [
    { chapter: "question", rows: [lead], cols: [GDP],
      title: "Are prices high in rich countries?",
      text: `Start with ${q.c(lead)}: ${q.place(GDP, lead)} on GDP per person, at ${q.val(GDP, lead)}.`,
      ask: "So what does a Big Mac cost there?" },
    { chapter: "expected", rows: [lead], cols: [GDP, MAC],
      title: `${cap(q.c(lead))} has the most expensive Big Mac: ${q.val(MAC, lead)}`,
      text: `It is ${q.place(MAC, lead)} on Big Mac price. A rich country with a high price, just as you might expect.`,
      ask: "Then prices must be climbing fast there too?" },
    { chapter: "twist", rows: [lead], cols: [MAC, INF],
      title: `Yet on inflation, ${q.c(lead)} is only ${q.place(INF, lead)}`,
      text: `Prices there rose ${q.val(INF, lead)} in ${q.period(INF)}. The Big Mac shows how expensive a country is; inflation shows how fast prices are changing.`,
      ask: "But is everything expensive in a rich country?" },
    { chapter: "second-twist", rows: [second], cols: [GDP, GAS],
      title: `${cap(q.c(second))} is #${q.rank(GDP, second)} on GDP per person, but ${q.place(GAS, second)} on gasoline price`,
      text: `A liter costs ${q.val(GAS, second)} there and ${q.val(GAS, lead)} in ${q.c(lead)}. A country can be near the top on income and near the bottom on the price of one product.`,
      ask: "Does “rich” itself depend on local prices?" },
    { chapter: "lens", rows: [...new Set([before, after, ...moved])], cols: [GDP, PPP],
      title: `Count what money buys, and ${q.c(after)} replaces ${q.c(before)} at #1`,
      text: `Purchasing power adjusts GDP per person for local prices. ${cap(q.c(after))} goes from #${q.rank(GDP, after)} to #1${moved.length ? `; ${moved.map((x) => `${q.c(x)} goes from #${q.rank(GDP, x)} to #${q.rank(PPP, x)}`).join(" and ")}` : ""}.`,
      ask: "And where does your country land?" },
    q.yours([GDP, PPP, MAC, GAS, INF], "What about where you live?", "Pick a country to see its income and its prices side by side."),
    q.conclusion(GDP, [[MAC, "up"], [GAS, "up"], [INF, "not up"]],
      "Richer countries tend to have higher prices, but not faster-rising ones",
      `Each bar takes the richer half of the countries in both tables and counts how many are also in the upper half for that measure. ${HALF} ${LIMIT}`),
  ];
}

function ai(q: Reader): ThemeStep[] {
  const CHIPS = "ai-compute-capacity", MONEY = "ai-private-investment", MACHINES = "ai-supercomputers", USE = "generative-ai-users", GREEN = "renewable-electricity";
  const lead = q.leader(CHIPS), rival = q.leader(MACHINES), green = "NO";
  need(q.rank(MONEY, lead) === 1 && rival !== lead && q.rank(USE, lead) > 10);
  need(q.rank(CHIPS, green) <= 5 && q.rank(GREEN, green) <= 10 && q.depth(GREEN, lead) > 0.5 && green !== lead);
  return [
    { chapter: "question", rows: [lead], cols: [CHIPS],
      title: "Does leading on AI chips mean leading on everything in AI?",
      text: `Start with ${q.c(lead)}: ${q.place(CHIPS, lead)} on AI computing power, equal to ${q.val(CHIPS, lead)} high-end AI chips (Nvidia H100s).`,
      ask: "Does the money go there too?" },
    { chapter: "expected", rows: [lead], cols: [CHIPS, MONEY],
      title: `${cap(q.c(lead))} also draws the most private AI investment: ${q.val(MONEY, lead)}`,
      text: `It is ${q.place(MONEY, lead)} on private AI investment. The most chips and the most money, just as you might expect.`,
      ask: "Then it must have the most AI supercomputers?" },
    { chapter: "twist", rows: [lead, rival], cols: [CHIPS, MACHINES],
      title: `Yet ${q.c(rival)} has more AI supercomputers: ${q.val(MACHINES, rival)} to ${q.val(MACHINES, lead)}`,
      text: `The count treats a small cluster and a huge one alike. On computing power ${q.c(rival)} is #${q.rank(CHIPS, rival)}, with the equivalent of ${q.val(CHIPS, rival)} chips. Only known clusters are included.`,
      ask: "Do people in the leading country use AI the most?" },
    { chapter: "second-twist", rows: [lead], cols: [CHIPS, USE],
      title: `${cap(q.c(lead))} is #1 on computing power, but ${q.place(USE, lead)} on using generative AI`,
      text: `About ${q.val(USE, lead)} of working-age adults there use it. Owning the machines and using the tools are different things.`,
      ask: "And what kind of electricity is behind the machines?" },
    { chapter: "lens", rows: [lead, green], cols: [CHIPS, GREEN],
      title: `Look at the power supply, and ${q.c(green)} stands out instead`,
      text: `${cap(q.c(green))} is #${q.rank(CHIPS, green)} on AI computing power and makes ${q.val(GREEN, green)} of its electricity from renewables; ${q.c(lead)} makes ${q.val(GREEN, lead)} (${q.place(GREEN, lead)}). These shares describe the whole grid, not the part AI uses.`,
      ask: "And where does your country land?" },
    q.yours([USE, MONEY, CHIPS, MACHINES, GREEN], "What about where you live?", "Pick a country to see how much it uses AI beside what it has to run it."),
    q.conclusion(CHIPS, [[MONEY, "up"], [USE, "flat"]],
      "More computing power tends to go with more AI investment, but hardly with wider AI use",
      `Each bar takes the upper half of countries on AI computing power and counts how many are also in the upper half for that measure. ${HALF} Few countries have known AI supercomputers, so a country or two could shift these counts.`),
  ];
}

function aging(q: Reader): ThemeStep[] {
  const OLD = "older-population", RATIO = "old-age-dependency", COUNT = "elderly-population-count", KIDS = "youth-share", WORK = "labor-force-participation", JOBLESS = "unemployment";
  const lead = "JP", other = "IT", crowd = q.leader(COUNT);
  need(q.rank(OLD, lead) <= 10 && q.rank(RATIO, lead) <= 10 && q.depth(WORK, lead) < 0.5);
  need(q.rank(OLD, other) <= 10 && q.depth(WORK, other) > 0.6);
  need(q.rank(OLD, crowd) > 10 && q.rank(COUNT, lead) > q.rank(OLD, lead));
  return [
    { chapter: "question", rows: [lead], cols: [OLD],
      title: "Do the oldest countries have the fewest people at work?",
      text: `Start with ${q.c(lead)}: ${q.place(OLD, lead)} on the share of people aged 65 and over, at ${q.val(OLD, lead)}.`,
      ask: "How many is that for each person of working age?" },
    { chapter: "expected", rows: [lead], cols: [OLD, RATIO],
      title: `${cap(q.c(lead))} has ${q.val(RATIO, lead)} older people for every 100 of working age`,
      text: `That is ${q.place(RATIO, lead)}. An old country with many older people to each person of working age, just as you might expect.`,
      ask: "Then few people there must be working?" },
    { chapter: "twist", rows: [lead], cols: [OLD, WORK],
      title: `Yet ${q.c(lead)} is ${q.place(WORK, lead)} on people in the labor force`,
      text: `${q.val(WORK, lead)} of people aged 15 and over work or look for work, which puts it in the upper half of the table.`,
      ask: "Is it the same in other old countries?" },
    { chapter: "second-twist", rows: [lead, other], cols: [OLD, WORK],
      title: `${cap(q.c(other))} is almost as old, but ${q.place(WORK, other)} on people in the labor force`,
      text: `There, ${q.val(WORK, other)} of people aged 15 and over work or look for work. The two are #${q.rank(OLD, lead)} and #${q.rank(OLD, other)} on age, and far apart on work.`,
      ask: "So where do most older people live?" },
    { chapter: "lens", rows: [crowd, lead], cols: [OLD, COUNT],
      title: `Count people instead of shares, and ${q.c(crowd)} goes from #${q.rank(OLD, crowd)} to #1`,
      text: `${cap(q.c(crowd))} has ${q.val(COUNT, crowd)} people aged 65 and over; ${q.c(lead)} has ${q.val(COUNT, lead)} and is #${q.rank(COUNT, lead)}. A share shows how old a country is; a count shows how many older people live there.`,
      ask: "And where does your country land?" },
    q.yours([OLD, RATIO, KIDS, WORK, JOBLESS], "What about where you live?", "Pick a country to see its age beside its labor market."),
    q.conclusion(OLD, [[KIDS, "down"], [WORK, "flat"], [JOBLESS, "flat"]],
      "Older countries have fewer children, but not clearly fewer people at work",
      `Each bar takes the older half of the countries in both tables and counts how many are also in the upper half for that measure. ${HALF} Labor-force participation is measured over everyone aged 15 and over, including people who have retired.`),
  ];
}

/** The front page asks whether the biggest oil producers run on clean power, so the ten of them are compared at every turn. */
function energy(q: Reader): ThemeStep[] {
  const OIL = "oil-production", FOSSIL = "electricity-fossil-share", GREEN = "renewable-electricity", COAL = "electricity-coal-share", EV = "ev-market-share", NUCLEAR = "electricity-nuclear-share";
  const ten = q.first(OIL, 10), top = ten[0], tenth = ten[9];
  const by = (id: string) => ten.filter((c) => q.has(id, c)).sort((a, b) => q.amount(id, b) - q.amount(id, a));
  const [f1, f2] = by(FOSSIL), [g1, g2] = by(GREEN);
  need(q.amount(FOSSIL, f2) > 90 && q.amount(GREEN, g2) > 50 && q.rank(OIL, g1) < q.rank(OIL, f1));
  const clean = "NO";
  need(q.rank(OIL, clean) > 10 && q.depth(OIL, clean) < 0.15 && q.amount(GREEN, clean) > 95 && q.amount(GREEN, clean) > q.amount(GREEN, g1));
  // Nuclear changes the order of two of the ten, and outweighs renewables in a third.
  const up = "US", down = "CN", atom = "RU";
  need([up, down, atom].every((c) => ten.includes(c)) && q.amount(GREEN, down) > q.amount(GREEN, up) && q.amount(NUCLEAR, atom) > q.amount(GREEN, atom));
  need(q.amount(GREEN, up) + q.amount(NUCLEAR, up) > q.amount(GREEN, down) + q.amount(NUCLEAR, down));
  return [
    { chapter: "question", rows: [top, tenth], cols: [OIL],
      title: "Do big oil producers run on fossil fuels?",
      text: `Start with the ten biggest, from ${q.c(top)} at ${q.val(OIL, top)} barrels a day to ${q.c(tenth)} at ${q.val(OIL, tenth)}.`,
      compare: q.compare(ten, [OIL], [top, tenth], `Oil production, barrels a day, ${q.period(OIL)}`),
      ask: "What keeps the lights on in these ten?" },
    { chapter: "expected", rows: [f1, f2], cols: [FOSSIL],
      title: `${cap(q.c(f1))} makes ${q.val(FOSSIL, f1)} of its electricity from fossil fuels, and ${q.c(f2)} ${q.val(FOSSIL, f2)}`,
      text: "Big oil producers that run on fossil fuels, just as you might expect.",
      compare: q.compare(ten, [FOSSIL], [f1, f2], `Electricity from fossil fuels, ${q.period(FOSSIL)}`),
      ask: "So do all ten look like this?" },
    { chapter: "twist", rows: [g1, g2], cols: [OIL, GREEN],
      title: `Yet ${q.c(g1)} makes ${q.val(GREEN, g1)} of its electricity from renewables, and ${q.c(g2)} ${q.val(GREEN, g2)}`,
      text: `${cap(q.c(g2))} is #${q.rank(OIL, g2)} on oil production and ${q.c(g1)} #${q.rank(OIL, g1)}, ahead of ${q.c(f1)}. The ten run on very different mixes.`,
      compare: q.compare(ten, [GREEN], [g1, g2], `Electricity from renewables, ${q.period(GREEN)}`),
      ask: "Can an oil producer go almost entirely without fossil-fuel power?" },
    { chapter: "second-twist", rows: [clean], cols: [OIL, GREEN, FOSSIL],
      title: `${cap(q.c(clean))} is #${q.rank(OIL, clean)} on oil, and makes ${q.val(GREEN, clean)} of its electricity from renewables`,
      text: `Fossil fuels make just ${q.val(FOSSIL, clean)}. The two tables count different things: oil production is what a country pumps, wherever it is used; the electricity shares are what its own power plants run on.`,
      ask: "Are renewables the only power that is not fossil?" },
    { chapter: "lens", rows: [up, down, atom], cols: [GREEN, NUCLEAR],
      title: `Count nuclear too, and ${q.c(up)} passes ${q.c(down)}`,
      text: `On renewables alone, ${q.c(down)} is ahead, ${q.val(GREEN, down)} to ${q.val(GREEN, up)}. With nuclear, ${q.c(up)} reaches ${q.sum(GREEN, NUCLEAR, up)} and ${q.c(down)} ${q.sum(GREEN, NUCLEAR, down)}. ${cap(q.c(atom))} gets more from nuclear (${q.val(NUCLEAR, atom)}) than from renewables (${q.val(GREEN, atom)}).`,
      compare: q.compare(ten, [GREEN, NUCLEAR], [up, down, atom], `Electricity from renewables and nuclear, ${q.period(GREEN)}`, ["Renewables", "Nuclear"]),
      ask: "And what does your country run on?" },
    q.yours([GREEN, NUCLEAR, FOSSIL, EV, OIL], "What powers the country where you live?", "Pick a country to see its electricity, its new cars and its oil side by side."),
    q.conclusion(OIL, [[FOSSIL, "flat"], [GREEN, "flat"], [COAL, "flat"]],
      "Pumping more oil says little about how a country makes its electricity",
      `Each bar takes the upper half of countries on oil production and counts how many are also in the upper half for that measure. ${HALF} All three sit close to that mark.`),
  ];
}

function trade(q: Reader): ThemeStep[] {
  const OUT = "merchandise-exports", IN = "merchandise-imports", OPEN = "trade-openness", FDI = "fdi-inflows", SENT = "remittances", SENT_GDP = "remittances-gdp", BALANCE = "external-balance-gdp";
  const lead = q.leader(OUT), small = "LU", total = q.leader(SENT), reliant = q.leader(SENT_GDP);
  need(q.rank(IN, lead) <= 3 && q.depth(OPEN, lead) > 0.5);
  need(q.rank(OPEN, small) <= 5 && q.rank(OUT, small) > 50);
  need(total !== reliant && q.rank(SENT_GDP, total) > 10 && q.rank(SENT, reliant) > 10);
  return [
    { chapter: "question", rows: [lead], cols: [OUT],
      title: "Do the biggest traders depend most on trade?",
      text: `Start with ${q.c(lead)}: ${q.place(OUT, lead)} on goods exports, at ${q.val(OUT, lead)}.`,
      ask: "Does it buy as much as it sells?" },
    { chapter: "expected", rows: [lead], cols: [OUT, IN],
      title: `${cap(q.c(lead))} is also #${q.rank(IN, lead)} on goods imports: ${q.val(IN, lead)}`,
      text: `It is near the top on both sides of trade, out of ${q.n(IN)} economies. A giant seller and a giant buyer, just as you might expect.`,
      ask: "Then its economy must depend on trade more than most?" },
    { chapter: "twist", rows: [lead], cols: [OUT, OPEN],
      title: `Yet next to its GDP, ${possessive(q.c(lead))} trade is only ${q.place(OPEN, lead)}`,
      text: `Exports plus imports equal ${q.val(OPEN, lead)} of its GDP. Dollars show how much a country trades; the share shows how large trade is beside everything else it produces.`,
      ask: "So which economies lean on trade the most?" },
    { chapter: "second-twist", rows: [small], cols: [OUT, OPEN],
      title: `${cap(q.c(small))} is #${q.rank(OUT, small)} on goods exports, but #${q.rank(OPEN, small)} on trade relative to GDP`,
      text: `Its exports and imports of goods and services add up to ${q.val(OPEN, small)} of GDP. The share can pass 100% since exports and imports are counted in full, while GDP counts only value added at home.`,
      ask: "Does the same flip happen with money sent home?" },
    { chapter: "lens", rows: [total, reliant], cols: [SENT, SENT_GDP],
      title: `Weigh money sent home against GDP, and ${q.c(reliant)} replaces ${q.c(total)} at #1`,
      text: `${cap(q.c(total))} receives the most from workers abroad, ${q.val(SENT, total)}, but is #${q.rank(SENT_GDP, total)} relative to GDP. In ${q.c(reliant)} the money equals ${q.val(SENT_GDP, reliant)} of GDP.`,
      ask: "And where does your country land?" },
    q.yours([OUT, IN, OPEN, BALANCE, SENT_GDP], "What about where you live?", "Pick a country to see how much it trades beside how much it depends on trade."),
    q.conclusion(OUT, [[IN, "up"], [FDI, "up"], [OPEN, "flat"]],
      "Bigger exporters also buy more and draw more investment, but do not depend more on trade",
      `Each bar takes the upper half of countries on goods exports and counts how many are also in the upper half for that measure. ${HALF} Large economies tend to be high on every dollar total; a share of GDP removes that size.`),
  ];
}

function innovation(q: Reader): ThemeStep[] {
  const FIXED = "internet-speed-fixed", MOBILE = "internet-speed-mobile", RESEARCH = "innovation-human-capital-research", OUTPUT = "innovation-knowledge-technology", USE = "generative-ai-users", IT = "ict-services-exports", IT_SHARE = "ict-service-export-share", GII = "global-innovation-index";
  const lead = q.leader(FIXED), slow = "GB", maker = q.leader(OUTPUT), big = "US", small = "IL";
  need(q.rank(RESEARCH, lead) <= 5);
  need(q.rank(RESEARCH, slow) <= 10 && q.depth(MOBILE, slow) > 0.5);
  need(q.rank(USE, maker) > 50);
  need(q.rank(IT, big) < q.rank(IT, small) && q.rank(IT_SHARE, small) <= 5 && q.rank(IT_SHARE, big) > 50);
  return [
    { chapter: "question", rows: [lead], cols: [FIXED],
      title: "Do the most connected countries also do the most research?",
      text: `Start with ${q.c(lead)}: ${q.place(FIXED, lead)} on home broadband, with a median download speed of ${q.val(FIXED, lead)}.`,
      ask: "How does it score on research?" },
    { chapter: "expected", rows: [lead], cols: [FIXED, RESEARCH],
      title: `${cap(q.c(lead))} is also #${q.rank(RESEARCH, lead)} on human capital and research`,
      text: `It scores ${q.val(RESEARCH, lead)} out of 100 in the Global Innovation Index, among ${q.n(RESEARCH)} economies. Fast internet and strong research together, just as you might expect.`,
      ask: "So is every research leader well connected?" },
    { chapter: "twist", rows: [slow], cols: [RESEARCH, MOBILE],
      title: `Yet ${q.c(slow)} is #${q.rank(RESEARCH, slow)} on research and ${q.place(MOBILE, slow)} on mobile speed`,
      text: `Its median mobile download is ${q.val(MOBILE, slow)}. A country can score high on universities and research with phones slower than in most listed countries.`,
      ask: "Do the top producers of technology use AI the most?" },
    { chapter: "second-twist", rows: [maker], cols: [OUTPUT, USE],
      title: `${cap(q.c(maker))} is #1 on knowledge and technology output, but ${q.place(USE, maker)} on using generative AI`,
      text: `An estimated ${q.val(USE, maker)} of working-age adults there use it. Producing technology and using it day to day are measured separately.`,
      ask: "Who sells the most digital services, then?" },
    { chapter: "lens", rows: [big, small], cols: [IT, IT_SHARE],
      title: `Count shares instead of dollars, and ${q.c(small)} passes ${q.c(big)}`,
      text: `${cap(q.c(big))} is #${q.rank(IT, big)} on IT and software exports, at ${q.val(IT, big)}, but #${q.rank(IT_SHARE, big)} by their share of its service exports. ${cap(q.c(small))} goes from #${q.rank(IT, small)} to #${q.rank(IT_SHARE, small)}.`,
      ask: "And where does your country land?" },
    q.yours([GII, RESEARCH, FIXED, MOBILE, USE], "What about where you live?", "Pick a country to see its innovation scores beside its internet speeds."),
    q.conclusion(RESEARCH, [[FIXED, "up"], [MOBILE, "up"], [USE, "up"]],
      "Countries that score higher on research tend to have faster internet and wider AI use",
      `Each bar takes the upper half of countries on human capital and research and counts how many are also in the upper half for that measure. ${HALF} ${LIMIT}`),
  ];
}

const STORIES: Record<string, (q: Reader, m: RankMatrix) => ThemeStep[]> = {
  "wealth-and-cost-of-living": wealth, "ai-infrastructure": ai, "aging-and-work": aging,
  "energy-transition": energy, "trade-and-globalization": trade, "innovation-and-digital": innovation,
};

/** The theme's own story, or undefined when it has none or one of its claims no longer holds in the data. */
export function themeStory(id: string, m: RankMatrix, name: Name): ThemeStory | undefined {
  const tell = STORIES[id];
  if (!tell) return undefined;
  let steps: ThemeStep[];
  try { steps = tell(reader(m, name), m); } catch (e) { if (e instanceof Dropped) return undefined; throw e; }
  const missing = [...new Set(steps.flatMap((s) => s.rows))].filter((c) => !m.rows.some((r) => r.code === c));
  const rows = missing.map((code): Row => {
    const ranks = m.columns.map((c) => ranked(c.ranking).find((e) => e.country === code)?.rank);
    return { code, name: name(code) ?? code, flag: flagEmoji(code), ranks, top10: ranks.filter((k) => k !== undefined && k <= 10).length };
  });
  return { steps, matrix: { columns: m.columns, rows: [...m.rows, ...rows] }, added: rows.map((r) => r.name) };
}

/** One country's place and figure in each reader table (null where the table does not list it). */
export type ReaderRow = { code: string; name: string; flag: string; cells: ({ rank: number; value: string } | null)[] };
export type ReaderTables = { cols: { id: string; label: string; n: number }[]; rows: ReaderRow[] };

/** Every country listed in the first of these tables and in at least two more, by name. */
export function readerTables(m: RankMatrix, ids: string[], name: Name): ReaderTables {
  return readerRows(ids.flatMap((id) => m.columns.filter((c) => c.ranking.id === id)), name, 3);
}

/** Every country listed in the first table and in at least `min` of them. */
export function readerRows(columns: { ranking: Ranking; label: string; n: number }[], name: Name, min: number): ReaderTables {
  const lists = columns.map((c) => new Map(ranked(c.ranking).map((e) => [e.country!, { rank: e.rank, value: formatValue(c.ranking, e.value) }])));
  const rows = columns[0].ranking.items.map((item) => ({
    code: item.country!, name: name(item.country!) ?? item.name, flag: flagEmoji(item.country!), cells: lists.map((l) => l.get(item.country!) ?? null),
  })).filter((r) => r.cells.filter(Boolean).length >= min).sort((a, b) => a.name.localeCompare(b.name));
  return { cols: columns.map((c) => ({ id: c.ranking.id, label: c.label, n: c.n })), rows };
}
