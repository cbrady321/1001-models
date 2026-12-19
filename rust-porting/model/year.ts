// The inputs as seen in a calendar year. Inputs describe 2026; time moves six things:
// the agent share, the review penalty, the Rust premium, the leftover port costs, C's safety gap
// with Rust (only when the pace sets close_c), and (derived, not timed) each language's checking effort.
import { agentShare } from './pace.ts';
import type { Pace } from './pace.ts';
import type { Globals, LangName, LangValues, Params } from './inputs.ts';

export const START = 2026;   // the year the inputs describe; the halvings count from the pace's `from` (December 2026)

export type YearGlobals = Globals & { s: number; review_pen: number };
export type YearLang = LangValues & { agent: number };
export type Year = { g: YearGlobals; L: Record<LangName, YearLang> };
export type YearCache = Map<string, Year>;

export function atYear(P: Params, year: number, S: Pace, cache?: YearCache): Year {
  const key = year.toFixed(3);
  const hit = cache?.get(key);
  if (hit) return hit;
  const g = { ...P.G, s: agentShare(year, S), review_pen: 0 } as YearGlobals;
  // Unfamiliar-language review penalty: full in 2026, gone by review_end (a fixed date, not tied to the pace).
  const span = Math.max(P.T.review_end - START, 1e-9);
  g.review_pen = g.rust_review_penalty * Math.min(Math.max((P.T.review_end - year) / span, 0), 1);
  // Port costs that keep falling after the inputs' date (S.from), each at its own halving time (0 = no halving).
  for (const k of Object.keys(P.DECAY) as (keyof Params['DECAY'])[]) {
    const h = S[k];
    if (h > 0) {
      const f = 0.5 ** (Math.max(year - S.from, 0) / h);
      for (const name of P.DECAY[k]) g[name] *= f;
    }
  }
  const L = {} as Record<LangName, YearLang>;
  for (const n of Object.keys(P.L) as LangName[]) {
    // Checking effort: a shared behavioural part plus a language-dependent slice.
    L[n] = { ...P.L[n], agent: (1 - g.lang_slice) + g.lang_slice * P.L[n].lang_defect };
  }
  // C's safety gap: its extra language-dependent defects and security cost over Rust's halve every
  // close_c years, as agents get better at proving C safe. Off (0) by default.
  if (S.close_c > 0) {
    const f = 0.5 ** (Math.max(year - S.from, 0) / S.close_c);
    for (const k of ['lang_defect', 'sec'] as const) L.c[k] = P.L.rust[k] + (P.L.c[k] - P.L.rust[k]) * f;
    L.c.agent = (1 - g.lang_slice) + g.lang_slice * L.c.lang_defect;
  }
  L.rust.prem = Math.min(P.L.rust.prem * (1 - P.T.prem_decay) ** (year - START), 0.25);
  const y = { g, L };
  cache?.set(key, y);
  return y;
}
