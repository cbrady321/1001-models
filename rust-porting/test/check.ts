// Checks the TypeScript model against outputs recorded from the Python model (reference-python.json)
// and the old browser model (reference-js.json). Run: node test/check.ts
// New-project cases use spend_sigma 0, where the analytic expectation equals the Python Monte Carlo exactly.
import { readFileSync } from 'node:fs';
import { params } from '../model/inputs.ts';
import { pace as pace0, agentShare, FAST_MONTHS, SLOW_MONTHS, LEGACY_ANCHOR } from '../model/pace.ts';
// The references were recorded with the old pace anchor, halvings counted from January 2026, and no
// human floor or test-building cost (human.ts), so the checks run that way.
const pace = (m: number) => pace0(m, true, LEGACY_ANCHOR, 0, 2026);
import { atYear } from '../model/year.ts';
import { unitCost } from '../model/cost.ts';
import { savingShare } from '../model/saving.ts';
import { portValue, bestPort, breakeven, thresholds } from '../model/port.ts';
import { projectCosts, projectSplit, expectedBest } from '../model/project.ts';
import { rng } from '../model/uncertainty.ts';

const P = params();
P.G.port_floor_h = 0; P.G.oracle_h_kloc = 0;
const BAND: Record<string, ReturnType<typeof pace>> = { fast: pace(FAST_MONTHS), slow: pace(SLOW_MONTHS) };
const load = (f: string) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8')).cases as any[];

let n = 0, bad = 0;
const fails = new Map<string, number>();
function same(kind: string, got: number, want: number | null, where: string) {
  n++;
  const w = want ?? Infinity;
  const ok = got === w || Math.abs(got - w) <= 1e-9 * Math.max(1, Math.abs(w));
  if (!ok) {
    bad++;
    fails.set(kind, (fails.get(kind) ?? 0) + 1);
    if ((fails.get(kind) ?? 0) <= 3) console.log(`${kind} ${where}: got ${got}, want ${w}`);
  }
}

const DETAIL: Record<string, string> = { _duration_yr: 'duration_yr', _saving_share: 'saving_share', _p_fail: 'p_fail' };
for (const c of load('./reference-python.json')) {
  const a = c.args, S = BAND[a.band], tag = JSON.stringify(a).slice(0, 120);
  switch (c.kind) {
    case 'share': same(c.kind, agentShare(a.year, S), c.want, tag); break;
    case 'unit': same(c.kind, unitCost(a.lang, atYear(P, a.year, S), a.t, a.newTeam), c.want, tag); break;
    case 'saving': { const { g, L } = atYear(P, 2026, BAND.fast);
      same(c.kind, savingShare(a.svc.lang, a.svc.tgt, a.svc, a.x, g.realizability, g, L), c.want, tag); break; }
    case 'breakeven': same(c.kind, breakeven(P, a.svc, a.year, S, a.partial), c.want, tag); break;
    case 'npv': { const v = portValue(P, a.svc, a.x, a.year, S) as any;
      for (const [k, w] of Object.entries(c.want)) same(c.kind, v[DETAIL[k] ?? k], w as number, `${tag} ${k}`); break; }
    case 'best_port': { const [x, v] = bestPort(P, a.svc, a.year, S); same(c.kind, x, c.want[0], tag); same(c.kind, v, c.want[1], tag); break; }
    case 'project': { const r = projectCosts(P, a.proj, 'rust', a.year, S, 3) as any;
      for (const [k, w] of Object.entries(c.want)) same(c.kind, r[k], w as number, `${tag} ${k}`); break; }
    default: throw new Error('unknown kind ' + c.kind);
  }
}
for (const c of load('./reference-js.json')) {
  const a = c.args, S = pace(a.months), tag = JSON.stringify(a).slice(0, 120);
  if (c.kind === 'thresholds') { const t = thresholds(P, a.svc, a.year, S); same(c.kind, t.hot, c.want[0], tag); same(c.kind, t.all, c.want[1], tag); }
  else if (c.kind === 'split') {
    const r = projectSplit(P, a.proj, 'rust', a.bill, a.year, S);
    [r.usual.people, r.usual.servers, r.target.people, r.target.servers, r.cut].forEach((v, i) => same(c.kind, v, c.want[i], tag));
  } else throw new Error('unknown kind ' + c.kind);
}

// The analytic expectation of the best port against a direct Monte Carlo (statistical, not exact).
{
  const lines: [number, number][] = [[0.3, -40000], [0.8, -150000], [1.2, -320000]];
  const e = expectedBest(lines, 200000, 1.1), r = rng(7);
  let sum = 0, pos = 0; const N = 400000;
  for (let i = 0; i < N; i++) {
    const z = Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r()), s = 200000 * Math.exp(1.1 * z);
    const v = Math.max(0, ...lines.map(([a, b]) => a * s + b)); sum += v; if (v > 0) pos++;
  }
  const mc = sum / N, ok = Math.abs(e.mean - mc) / mc < 0.02 && Math.abs(e.pPositive - pos / N) < 0.01;
  n++; if (!ok) { bad++; console.log(`expectedBest: analytic ${e.mean}, ${e.pPositive}; sampled ${mc}, ${pos / N}`); }
}

// human.ts: the floor and test-building hours add to a port's hours as stated, the floor never falls,
// and the halvings start at the pace's `from` date.
{
  const Q = params(), S = pace0(FAST_MONTHS), svc = { lang: 'java', tgt: 'rust', kloc: 50, spend: 0, exposure: 0.5,
    life: 6, growth: 0.1, newTeam: false, compute: 0.6, mem_bound: 0.4, f: 0.5 } as const;
  const hrs = (G: Partial<typeof Q.G>, y: number) => { const R = { ...Q, G: { ...Q.G, ...G } };
    return -portValue(R, svc, 1, y, S).port_labor; };
  const off = { port_floor_h: 0, oracle_h_kloc: 0 };
  for (const y of [S.from, 2030]) {
    const { g, L } = atYear(Q, y, S), rate = Q.G.eng_rate * (1 + L.rust.prem);
    same('human', hrs({}, y) - hrs(off, y), (Q.G.port_floor_h + 50 * Q.G.test_gap * g.oracle_h_kloc) * rate, `labor ${y}`);
    same('human', atYear(Q, y, S).g.port_floor_h, Q.G.port_floor_h, `floor ${y}`);
  }
  same('human', atYear(Q, S.from, S).g.resid_port, Q.G.resid_port, 'no halving before from');
}

console.log(`${n} values checked, ${bad} mismatches` + (bad ? ' ' + JSON.stringify(Object.fromEntries(fails)) : ''));
process.exitCode = bad ? 1 : 0;
