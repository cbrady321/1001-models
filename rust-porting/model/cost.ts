// What 1,000 lines of finished code cost to write in a language, in a given year.
import type { LangName } from './inputs.ts';
import type { Year } from './year.ts';

// $ per KLOC of build-equivalent effort in `lang`. Humans do share (1 - s) of the work at their
// language productivity, with a ramp if the team is new to the language (t = years since it started);
// agents do share s, leaving human checking whose size depends on how checkable the language is.
export function unitCost(lang: LangName, { g, L }: Year, t = 0, newTeam = false): number {
  let ph = L[lang].prod, pa = L[lang].agent;
  if (newTeam) {
    ph *= 1 + g.ramp * 0.5 ** (Math.max(t, 0) / g.ramp_halflife);
    pa *= 1 + g.review_pen;
  }
  const hours = g.h_new * ((1 - g.s) * ph + g.s * g.resid_build * pa);
  return hours * g.eng_rate * (1 + L[lang].prem) + g.s * g.agent_cost_kloc * pa;
}
