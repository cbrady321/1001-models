// When to port a service that is retired on a fixed date. Waiting lowers the port's price, but each
// year waited gives up that year's savings and shortens the years left to earn the price back.
// For each start month from `from` to a year before retirement, the port's value is counted in
// money at `from` (bill grown to the start date, then discounted back to `from`).
import { NOW } from './pace.ts';
import { portNpv, bestPort } from './port.ts';
import type { Params } from './inputs.ts';
import type { Pace } from './pace.ts';
import type { Service } from './port.ts';
import type { YearCache } from './year.ts';

export type Timing = {
  first?: number;   // earliest start at which the port pays (value > 0), or undefined
  best?: number;    // start at which its value at `from` is highest, if that value is > 0
  value_best: number; value_now: number;
};

// svc.spend is the bill at `from`; svc.life is ignored (retire sets it). partial: the best share of
// the code to port at each start, not only all of it.
export function portTiming(P: Params, svc: Service, retire: number, S: Pace, partial = false,
                           from = NOW, cache?: YearCache): Timing {
  const r = P.G.discount_rate;
  let first: number | undefined, best: number | undefined, vBest = -Infinity, vNow = 0;
  for (let i = 0; from + i / 12 <= retire - 1 + 1e-9; i++) {
    const y = from + i / 12, s: Service = { ...svc, spend: svc.spend * (1 + svc.growth) ** (i / 12), life: retire - y };
    const v = (partial ? bestPort(P, s, y, S, cache)[1] : portNpv(P, s, 1, y, S, cache)) * (1 + r) ** -(i / 12);
    if (i === 0) vNow = v;
    if (first === undefined && v > 0) first = y;
    if (v > vBest) { vBest = v; best = y; }
  }
  return { first, best: vBest > 0 ? best : undefined, value_best: Math.max(vBest, 0), value_now: vNow };
}
