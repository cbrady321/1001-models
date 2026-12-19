// New projects: what each way of starting one costs over its life.
//
// The server bill is uncertain: lognormal around spend_median, and the project may be shut down at
// year 2. Every strategy's cost is linear in the bill except "port later", whose option is the best
// of several lines in the bill at the decision year (a convex, piecewise-linear function). So the
// expected costs are computed exactly from the lognormal, with no random draws.
import { unitCost } from './cost.ts';
import { bilingualTax, savingShare } from './saving.ts';
import { atYear } from './year.ts';
import { portLine } from './port.ts';
import type { LangName, Params, ProjectInputs } from './inputs.ts';
import type { Pace } from './pace.ts';
import type { YearCache } from './year.ts';
import type { Service } from './port.ts';

export type Project = Omit<ProjectInputs, 'desc' | 'share'> & { newTeam?: boolean };

// Expected discounted lifetime cost of each strategy (lower is better), and port_rate: the chance
// the port-later option is used.
//   L             build and run in the usual language
//   T_now         build in the target language from day one
//   hybrid        build in the usual language with the hot share (hybrid_share) in the target
//   L_port_later  build in the usual language, then at decideYear port the best share if it pays
export type Strategies = { L: number; T_now: number; hybrid: number; L_port_later: number; port_rate: number };
export const STRATEGIES = ['L', 'T_now', 'hybrid', 'L_port_later'] as const;
const KILL_YEAR = 2;

const disc = (t: number, r: number) => (1 + r) ** -t;
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

export function projectCosts(P: Params, proj: Project, tgt: LangName, year: number, S: Pace,
                             decideYear = 3, cache?: YearCache): Strategies {
  const newTeam = proj.newTeam ?? true;
  const Y0 = atYear(P, year, S, cache), { g: g0, L: L0 } = Y0;
  const src = proj.lang, kloc = proj.kloc, years = range(proj.life);
  const alive = (t: number) => t <= KILL_YEAR ? 1 : 1 - proj.p_kill;            // chance still running in year t
  const meanBill = proj.spend_median * Math.exp(proj.spend_sigma ** 2 / 2);
  const ramp = (t: number) => Math.min(1, t / proj.ramp_years);
  const d = years.map(t => disc(t, g0.discount_rate));

  // Yearly maintenance ($) as agents take over more of the work.
  const Ys = years.map(t => atYear(P, year + t - 0.5, S, cache));
  const mSrc = Ys.map(Y => g0.maint_frac * kloc * unitCost(src, Y));
  const mTgt = Ys.map((Y, i) => g0.maint_frac * kloc * unitCost(tgt, Y, years[i] - 0.5, newTeam));

  const buildSrc = kloc * unitCost(src, Y0);
  let buildTgt = 0;
  for (let i = 0; i < 6; i++) buildTgt += kloc * unitCost(tgt, Y0, i / 5, newTeam) / 6;   // ramp over the first year
  const reg = tgt === 'c' ? g0.reg_penalty_c * kloc : 0;
  const secSrc = proj.exposure * kloc * L0[src].sec;
  const secTgt = proj.exposure * kloc * L0[tgt].sec + reg;

  const lifetime = (build: number, runShare: number, maint: number[], sec: number) =>
    build + years.reduce((sum, t, i) => sum + d[i] * alive(t) * (meanBill * ramp(t) * (1 - runShare) + maint[i] + sec), 0);

  const rn = g0.realizability_new;
  const costL = lifetime(buildSrc, 0, mSrc, secSrc);
  const costT = lifetime(buildTgt, savingShare(src, tgt, proj, 1, rn, g0, L0), mTgt, secTgt);

  const xh = g0.hybrid_share;
  const mH = mSrc.map((m, i) => (1 - xh) * m + xh * mTgt[i] + bilingualTax(xh, g0) * m);
  const costH = lifetime((1 - xh) * buildSrc + xh * buildTgt, savingShare(src, tgt, proj, xh, rn, g0, L0), mH,
                         (1 - xh) * secSrc + xh * secTgt);

  // Port later: at decideYear, port the best share of a service with the years left, if it pays.
  let option = 0, portRate = 0;
  const remaining = proj.life - decideYear;
  if (remaining > 0) {
    const svc: Service = { lang: src, tgt, kloc, compute: proj.compute, mem_bound: proj.mem_bound, f: proj.f,
      exposure: proj.exposure, life: remaining, growth: 0, spend: 0, newTeam };
    const lines = P.X.map(x => portLine(P, svc, x, year + decideYear, S, cache));
    const open = decideYear < KILL_YEAR ? 1 : 1 - proj.p_kill;               // still running when deciding
    const e = expectedBest(lines, proj.spend_median * ramp(decideYear), proj.spend_sigma);
    option = open * e.mean * disc(decideYear, g0.discount_rate);
    portRate = open * e.pPositive;
  }
  return { L: costL, T_now: costT, hybrid: costH, L_port_later: costL - option, port_rate: portRate };
}

// Saving from starting in the target, against the best other strategy, as a share of the usual-language cost.
export function rustNowAdvantage(r: Strategies): number {
  return (Math.min(r.L, r.hybrid, r.L_port_later) - r.T_now) / r.L;
}

export function bestStrategy(r: Strategies): typeof STRATEGIES[number] {
  let best: typeof STRATEGIES[number] = STRATEGIES[0];
  for (const k of STRATEGIES) if (r[k] < r[best]) best = k;
  return best === 'L_port_later' && r.port_rate < 0.01 ? 'L' : best;   // option never used: same as plain L
}

// The usual language and the target, people and servers apart, for a project whose servers cost
// `bill` a year once busy (the mean bill: costs are linear in it). cut = share of the bill the target removes.
export type Side = { people: number; servers: number; total: number };
export function projectSplit(P: Params, proj: Project, tgt: LangName, bill: number, year: number, S: Pace,
                             cache?: YearCache): { usual: Side; target: Side; cut: number } {
  const Y0 = atYear(P, year, S, cache), { g: g0, L: L0 } = Y0, src = proj.lang, k = proj.kloc;
  const cut = savingShare(src, tgt, proj, 1, g0.realizability_new, g0, L0);
  const side = (isT: boolean): Side => {
    const name = isT ? tgt : src, nw = isT && (proj.newTeam ?? true);
    const reg = isT && tgt === 'c' && src !== 'c' ? g0.reg_penalty_c * k : 0;
    let people = 0, servers = 0;
    if (isT) for (let i = 0; i < 6; i++) people += k * unitCost(name, Y0, i / 5, nw) / 6;
    else people = k * unitCost(name, Y0);
    for (let t = 1; t <= proj.life; t++) {
      const w = disc(t, g0.discount_rate) * (t <= KILL_YEAR ? 1 : 1 - proj.p_kill);
      const Y = atYear(P, year + t - 0.5, S, cache);
      people += w * (g0.maint_frac * k * unitCost(name, Y, isT ? t - 0.5 : 0, nw) + proj.exposure * k * L0[name].sec + reg);
      servers += w * bill * Math.min(1, t / proj.ramp_years) * (isT ? 1 - cut : 1);
    }
    return { people, servers, total: people + servers };
  };
  return { usual: side(false), target: side(true), cut };
}

// E[max(0, max_i a_i s + b_i)] and P(that max > 0) for s = c * exp(sigma Z), Z standard normal.
// The max of lines is convex and piecewise linear: find its pieces, then add each piece's
// lognormal partial expectation.
export function expectedBest(lines: [number, number][], c: number, sigma: number): { mean: number; pPositive: number } {
  const all: [number, number][] = [[0, 0], ...lines];
  const top = (s: number) => all.reduce((bi, l, i) => (l[0] * s + l[1] > all[bi][0] * s + all[bi][1] ? i : bi), 0);
  if (sigma <= 0) { const [a, b] = all[top(c)]; const v = a * c + b; return { mean: v, pPositive: v > 0 ? 1 : 0 }; }
  const cuts = new Set<number>();
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [ai, bi] = all[i], [aj, bj] = all[j];
    if (ai !== aj) { const s = (bj - bi) / (ai - aj); if (s > 0 && isFinite(s)) cuts.add(s); }
  }
  const edges = [0, ...[...cuts].sort((p, q) => p - q), Infinity];
  const F = (h: number) => h <= 0 ? 0 : h === Infinity ? 1 : phi(Math.log(h / c) / sigma);                     // P(s < h)
  const G = (h: number) => h <= 0 ? 0 : (h === Infinity ? 1 : phi(Math.log(h / c) / sigma - sigma)) * c * Math.exp(sigma ** 2 / 2); // E[s; s < h]
  let mean = 0, pPositive = 0;
  for (let i = 0; i + 1 < edges.length; i++) {
    const lo = edges[i], hi = edges[i + 1];
    const probe = hi === Infinity ? (lo > 0 ? lo * 2 : 1) : (lo + hi) / 2;
    const k = hi === Infinity ? all.reduce((bi, l, j) => (l[0] > all[bi][0] || (l[0] === all[bi][0] && l[1] > all[bi][1]) ? j : bi), top(probe)) : top(probe);
    const [a, b] = all[k], p = F(hi) - F(lo);
    mean += a * (G(hi) - G(lo)) + b * p;
    if (a * probe + b > 0) pPositive += p;
  }
  return { mean, pPositive };
}

// Standard normal CDF (erfc approximation, fractional error < 1.2e-7).
function phi(z: number): number {
  const x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + 0.5 * x);
  const erfc = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806
    + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return z >= 0 ? 1 - erfc / 2 : erfc / 2;
}
