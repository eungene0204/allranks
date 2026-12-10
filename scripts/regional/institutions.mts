// OpenAlex files every school, council and ministry that ever published a paper under type "education". A university list
// must not rank them: a primary school with 50 citations drags the median down and turns "the median" into a 3,000× headline.
// Names only (OpenAlex gives no finer type), and deliberately narrow: "International School of Management" is a university.
const NOT_A_UNIVERSITY = new RegExp([
  String.raw`\b(?:primary|elementary|secondary|high|grammar|infant|junior|senior|preparatory|prep|girls'?|boys'?|public|private|catholic) schools?\b`,
  String.raw`\binternational school\b(?!\s+(?:of|for)\b)`,
  String.raw`\b(?<!latin )(?:american|british|canadian) school\b(?!\s+(?:of (?:classical|medicine)|at)\b)`,
  String.raw`^american school of\b(?! (?:classical|medicine))`,
  String.raw`\b(?:school district|community schools|united world college|dulwich college|kindergarten|early childhood)\b`,
  String.raw`\b(?:ministry|council|board of)\b`,
].join("|"), "i");

/** True for names that are schools, councils or government bodies rather than universities and colleges of higher education. */
export const isNonUniversity = (name: string): boolean => NOT_A_UNIVERSITY.test(name);
