// Figures a publisher has evidently misrecorded, left out wherever the series is read: the collector
// (scripts/sources/worldbank.mts) and the stored history (scripts/lib/annual-series.mts), so that both count the same countries.
// Each rule is a range the figure cannot plausibly be in, not a year: once the publisher corrects it, the country returns
// on the next update. Add a rule only after checking the series it is computed from, and say so in the ranking's `desc`.

const RULES: Record<string, (code: string, value: number) => boolean> = {
  // Grenada's broad money (FM.LBL.BMNY.CN) reads 3.21B in 2023, 0.28B in 2024 and 3.53B in 2025 XCD, and 89%, 7.6% and 92%
  // of GDP: 2024 is about a tenth of its neighbours, which makes growth -91% and then +1,169%. Checked 2026-12-12.
  "FM.LBL.BMNY.ZG": (code, value) => code === "GD" && (value < -50 || value > 200),
};

export const misrecorded = (indicator: string, code: string, value: number) => RULES[indicator]?.(code, value) ?? false;
