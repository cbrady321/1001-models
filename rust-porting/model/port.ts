// The value of porting an existing service, in part or in full, and the bills at which it pays.
import { unitCost } from './cost.ts';
import { bilingualTax, savingShare } from './saving.ts';
import { atYear } from './year.ts';
import { humanPortHours } from './human.ts';
import type { LangName, Params, Workload } from './inputs.ts';
import type { Pace } from './pace.ts';
import type { YearCache } from './year.ts';

export const HOURS_PER_ENG_YEAR = 1600;

// spend: server bill $/yr today; exposure: 1 = internet-facing; life: years left; growth: bill growth /yr;
// test_gap: share with no usable tests (default: the global input).
export type Service = Workload & { lang: LangName; tgt: LangName; kloc: number; spend: number; exposure: number;
  life: number; growth: number; newTeam: boolean; test_gap?: number };

// Where the value comes from. Positive helps the port. total = expected NPV.
export type PortValue = { infra: number; security: number; maint: number; bilingual: number; regulatory: number;
  port_labor: number; dual_run: number; escaped_defects: number; failure_risk: number; total: number;
  duration_yr: number; saving_share: number; p_fail: number };

const disc = (t: number, r: number) => (1 + r) ** -t;

// Expected NPV, at the start of `year`, of porting share x of svc to svc.tgt.
export function portValue(P: Params, svc: Service, x: number, year: number, S: Pace, cache?: YearCache): PortValue {
  const Y0 = atYear(P, year, S, cache), { g: g0, L: L0 } = Y0;
  const { lang: src, tgt, kloc, spend: S0, newTeam } = svc, s = g0.s;

  // Port effort: humans port at the old rewrite record, agents leave a residual.
  const ph = L0[tgt].prod * (newTeam ? 1 + g0.ramp * 0.5 : 1);   // mean ramp over a short port
  const pa = L0[tgt].agent * (newTeam ? 1 + g0.review_pen : 1);
  let hours = x * kloc * g0.h_new * ((1 - s) * g0.port_frac * g0.overrun_human * ph
                                     + s * g0.resid_port * g0.overrun_agent * pa);
  if (x > 0) hours += g0.port_fixed_h;
  const human = humanPortHours(g0, kloc, x, svc.test_gap);   // approvals, cutover, building the tests
  hours += human.floor + human.oracle;
  const portLabor = hours * g0.eng_rate * (1 + L0[tgt].prem) + s * x * kloc * g0.agent_cost_kloc * pa;
  const D = hours / (g0.team_size * HOURS_PER_ENG_YEAR);
  const dualRun = g0.dual_run * S0 * x;
  const portCost = portLabor + dualRun;
  const pFailAgent = Math.min(g0.p_fail_agent * (1 - g0.oracle) / 0.1, 0.5);
  const pFail = (1 - s) * g0.p_fail_human + s * pFailAgent;
  // Defects the tests and differential running miss surface in production in year 1.
  const escaped = x * kloc * g0.port_defects_kloc * (1 - g0.oracle) * g0.escape_cost * disc(1, g0.discount_rate);

  const share = savingShare(src, tgt, svc, x, g0.realizability, g0, L0);
  const btax = bilingualTax(x, g0);

  let infra = 0, security = 0, maint = 0, bilingual = 0, regulatory = 0;
  for (let t = 1; t <= Math.ceil(svc.life - 1e-9); t++) {
    // Benefits phase in once the port is done; a final part year counts for its part.
    const avail = Math.min(Math.max(t - D, 0), 1) * Math.min(svc.life - (t - 1), 1);
    if (avail <= 0) continue;
    const Y = atYear(P, year + t - 0.5, S, cache);
    const d = disc(t, g0.discount_rate) * avail;
    const mSrc = g0.maint_frac * kloc * unitCost(src, Y);
    const mTgt = g0.maint_frac * kloc * unitCost(tgt, Y, t - 0.5, newTeam);
    infra += d * S0 * (1 + svc.growth) ** t * share;
    security += d * svc.exposure * x * kloc * (L0[src].sec - L0[tgt].sec);
    maint -= d * x * (mTgt - mSrc);
    bilingual -= d * btax * mSrc;
    if (tgt === 'c' && src !== 'c') regulatory -= d * g0.reg_penalty_c * x * kloc;
  }
  const success = infra + security + maint + bilingual + regulatory - portCost - escaped;
  const total = (1 - pFail) * success - pFail * g0.sunk * portCost;
  return { infra, security, maint, bilingual, regulatory, port_labor: -portLabor, dual_run: -dualRun,
    escaped_defects: -escaped, failure_risk: total - success, total, duration_yr: D, saving_share: share, p_fail: pFail };
}

export const portNpv = (P: Params, svc: Service, x: number, year: number, S: Pace, cache?: YearCache) =>
  portValue(P, svc, x, year, S, cache).total;

// Port value is linear in today's bill: returns [slope per $ of bill, value at a bill of 0].
export function portLine(P: Params, svc: Service, x: number, year: number, S: Pace, cache?: YearCache): [number, number] {
  const b = portNpv(P, { ...svc, spend: 0 }, x, year, S, cache);
  const a = (portNpv(P, { ...svc, spend: 1e6 }, x, year, S, cache) - b) / 1e6;
  return [a, b];
}

// Best share to port, including not porting (x = 0, value 0): [x, value].
export function bestPort(P: Params, svc: Service, year: number, S: Pace, cache?: YearCache): [number, number] {
  let best: [number, number] = [0, 0];
  for (const x of P.X) {
    const v = portNpv(P, svc, x, year, S, cache);
    if (v > best[1]) best = [x, v];
  }
  return best;
}

// Lowest yearly bill at which some port (or, with partial false, the full port) has value >= 0.
export function breakeven(P: Params, svc: Service, year: number, S: Pace, partial = true, cache?: YearCache): number {
  let best = Infinity;
  for (const x of partial ? P.X : [1]) {
    const [a, b] = portLine(P, svc, x, year, S, cache);
    if (b >= 0) return 0;
    if (a > 0) best = Math.min(best, -b / a);
  }
  return best;
}

// The two bars, in $ per KLOC per year: hot = lowest bill where some port pays;
// all = lowest bill where porting all of it beats every partial port and not porting.
export function thresholds(P: Params, svc: Service, year: number, S: Pace, cache?: YearCache): { hot: number; all: number } {
  const lines = P.X.map(x => portLine(P, svc, x, year, S, cache));
  let hot = Infinity;
  for (const [a, b] of lines) {
    if (b >= 0) { hot = 0; break; }
    if (a > 0) hot = Math.min(hot, -b / a);
  }
  const [a1, b1] = lines[lines.length - 1];
  let lo = 0, hi = Infinity;
  for (const [ai, bi] of [[0, 0], ...lines.slice(0, -1)]) {
    if (a1 > ai) lo = Math.max(lo, (bi - b1) / (a1 - ai));
    else if (a1 < ai) hi = Math.min(hi, (bi - b1) / (a1 - ai));
    else if (b1 < bi) hi = -1;
  }
  const all = lo <= hi ? lo : Infinity;
  return { hot: hot / svc.kloc, all: Math.max(all, hot) / svc.kloc };
}

// Best share ported at each bill in `spends` (one line per share, by linearity): [shares, values].
export function bestShareAt(P: Params, svc: Service, spends: number[], year: number, S: Pace, cache?: YearCache): [number[], number[]] {
  const xs = spends.map(() => 0), vs = spends.map(() => 0);
  for (const x of P.X) {
    const [a, b] = portLine(P, svc, x, year, S, cache);
    spends.forEach((sp, i) => { const v = a * sp + b; if (v > vs[i]) { vs[i] = v; xs[i] = x; } });
  }
  return [xs, vs];
}
