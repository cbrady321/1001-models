// AI pace: how much of the work agents can do on their own, by calendar year, and how fast the port
// costs that do not follow that share keep falling. One number sets all of it: the doubling time.
//
// The level is anchored on measurement ("Past the ceiling", thousandandone.substack.com): in January 2026
// the largest piece of well-split work the best agents finished 99% of the time (T99) was 25 minutes, and
// it doubles every 2.8 months. Carried forward at that pace to NOW, T99 is about 6.4 hours. Both pace
// bands branch from NOW: the slow band assumes progress slows from today, not from January.
// Work is split into tasks with median MED = 35 min, and agents take the tasks within T99. So the agent
// share is logistic in the year, with its midpoint where T99 reaches MED and a 10% -> 90% spread of SPAN
// doubling times. The leftover port costs halve at fixed multiples of the doubling time (TIE).

export const FAST_MONTHS = 2.8;   // measured pace at the 99% bar
export const SLOW_MONTHS = 12;    // progress slows to a doubling a year
export const MEASURED = 2026.04, T99_MEASURED = 25 / 60;   // January 2026, hours
export const NOW = 2026.96;                                // December 2026
export const MED = 35 / 60, SPAN = 8;
export const TIE = { halve_compute: 1, halve_review: 2, halve_defects: 4, halve_dual_run: 4 };

// Where the curve is pinned: a year and T99 (hours) in that year.
export type Anchor = { year: number; t99: number };
export const ANCHOR: Anchor = { year: NOW, t99: T99_MEASURED * 2 ** ((NOW - MEASURED) / (FAST_MONTHS / 12)) };
// The anchor the recorded reference values were made with (T99 = 0.4 h in Nov 2026). Only test/check.ts uses it.
export const LEGACY_ANCHOR: Anchor = { year: 2026.9, t99: 40 / 100 };

// close_c: years for C's safety gap with Rust (its extra checking effort and security-defect cost) to
// halve, as agents get better at proving code safe. Set as a multiple of the doubling time; 0 = never.
// from: the date the halvings count from, the date the 2026 inputs describe (NOW: their evidence is late 2026).
export type Pace = { mid: number; k: number; close_c: number; from: number } & Record<keyof typeof TIE, number>;

export function pace(months: number, costsFall = true, a: Anchor = ANCHOR, closeC = 0, from = NOW): Pace {
  const D = months / 12;
  const p = { mid: a.year - D * Math.log2(a.t99 / MED), k: 2 * Math.log(9) / (SPAN * D), close_c: closeC * D, from } as Pace;
  for (const k of Object.keys(TIE) as (keyof typeof TIE)[]) p[k] = costsFall ? TIE[k] * D : 0;
  return p;
}

// Share of build and port work agents do on their own in `year`.
export function agentShare(year: number, p: Pace): number {
  return 1 / (1 + Math.exp(-p.k * (year - p.mid)));
}
