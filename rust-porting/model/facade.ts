// The model as the pages use it: one object holding the inputs, with plain functions of a
// service (or project), a year and the AI pace. Entry point of the bundle explorer/build.ts makes.
import { START, atYear } from './year.ts';
import { savingShare, bilingualTax } from './saving.ts';
import { portNpv, thresholds, breakeven } from './port.ts';
import { projectSplit } from './project.ts';
import { portTiming } from './timing.ts';
import { agentShare } from './pace.ts';
import type { LangName, Params, Workload } from './inputs.ts';
import type { Pace } from './pace.ts';
import type { Service } from './port.ts';
import type { Project } from './project.ts';
import type { YearCache } from './year.ts';

export { pace } from './pace.ts';
export { params } from './inputs.ts';

type Mix = Workload & { lang: LangName; tgt: LangName };

export function PathModel(P: Params) {
  return {
    share: (y: number, S: Pace) => agentShare(y, S),
    npv: (svc: Service, x: number, y: number, S: Pace, cache?: YearCache) => portNpv(P, svc, x, y, S, cache),
    thresholds: (svc: Service, y: number, S: Pace, cache?: YearCache) => thresholds(P, svc, y, S, cache),
    // Share of the server bill a full port removes (realizability included).
    saving: (svc: Mix, S: Pace) => { const { g, L } = atYear(P, START, S); return savingShare(svc.lang, svc.tgt, svc, 1, g.realizability, g, L); },
    // Yearly language tax per 1,000 lines: the part of the bill a full port would remove.
    tax: (svc: Mix & { spend: number; kloc: number }, S: Pace) => {
      const { g, L } = atYear(P, START, S);
      return svc.spend * savingShare(svc.lang, svc.tgt, svc, 1, g.realizability, g, L) / svc.kloc;
    },
    bilingual: (x: number) => bilingualTax(x, P.G),
    breakeven: (svc: Service, y: number, S: Pace, cache?: YearCache, partial = false) => breakeven(P, svc, y, S, partial, cache),
    // First and best start dates for a service retired at `retire` (timing.ts).
    timing: (svc: Service, retire: number, S: Pace, partial = false, cache?: YearCache) => portTiming(P, svc, retire, S, partial, undefined, cache),
    project: (proj: Project, tgt: LangName, bill: number, y: number, S: Pace, cache?: YearCache) =>
      projectSplit(P, proj, tgt, bill, y, S, cache),
  };
}
