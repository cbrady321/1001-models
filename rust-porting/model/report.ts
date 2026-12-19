// Runs every scenario and writes output/results.md (tables only; the charts are the model pages).
//   node model/report.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { params, PROJECTS, SERVICES, SHAPES, TRENDS } from './inputs.ts';
import { pace, agentShare, FAST_MONTHS, SLOW_MONTHS, NOW } from './pace.ts';
import { bestPort, bestShareAt, breakeven, portValue, portNpv } from './port.ts';
import { bestStrategy, projectCosts, rustNowAdvantage } from './project.ts';
import { drawParams, tornado } from './uncertainty.ts';
import type { LangName, Params } from './inputs.ts';
import type { Pace } from './pace.ts';
import type { Service } from './port.ts';

const P = params();
const BANDS = { fast: pace(FAST_MONTHS), slow: pace(SLOW_MONTHS) };
const YEARS = Array.from({ length: 15 }, (_, i) => 2022 + i), EVERY2 = YEARS.filter((_, i) => i % 2 === 0);
const SOURCES: LangName[] = ['python', 'node', 'java', 'go'];
const REF = { kloc: 50, exposure: 0.5, life: 6, growth: 0.10 };   // reference service for thresholds
const N = 200;

const pct = (v: number) => `${Math.round(v * 100)}%`;
function money(v: number): string {
  if (!isFinite(v)) return 'never';
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${(a / 1e3).toFixed(0)}k` : a.toFixed(0);
  return (v < 0 ? '-$' : '$') + s;
}
const firstYear = (vals: number[]) => { const i = vals.findIndex(v => v > 0); return i < 0 ? null : YEARS[i]; };
// New projects start on a quarterly grid from NOW, so "now" means a project started this month.
const STARTS = Array.from({ length: 41 }, (_, i) => NOW + i / 4);
const firstStart = (f: (y: number) => number) => { const y = STARTS.find(y => f(y) > 0); return y === undefined ? null : y; };
const when = (y: number | null) => y === null ? `after ${STARTS.at(-1)!.toFixed(0)}` : y <= NOW ? 'now' :
  `${['early', 'early', 'mid', 'mid', 'late', 'late'][Math.floor((y % 1) * 6)]} ${Math.floor(y)}`;
const NOW_LABEL = 'now (Dec 2026)';
const row = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
const head = (cells: string[]) => [row(cells), `|${'---|'.repeat(cells.length)}`];
const quantile = (xs: number[], q: number) => { const s = [...xs].sort((a, b) => a - b), i = (s.length - 1) * q, lo = Math.floor(i);
  return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };

const out: string[] = ['# Model results (v2: agent-written code)', '',
  'All inputs are placeholders until verified: read these as the *shape* of the answer, not its numbers. ' +
  "AI progress is anchored on a 25-minute horizon at the 99% reliability bar in January 2026, carried forward to today, and only the doubling time " +
  `is assumed. Fast is today's pace (a doubling every ${FAST_MONTHS} months); slow is progress slowing to a doubling every ` +
  `${SLOW_MONTHS} months. Leftover port costs halve at 1, 2 and 4 times the doubling time. Two cases, not a forecast.`, '',
  ...head(['Year', ...EVERY2.map(String)]),
  row(['agent share, fast', ...EVERY2.map(y => pct(agentShare(y, BANDS.fast)))]),
  row(['agent share, slow', ...EVERY2.map(y => pct(agentShare(y, BANDS.slow)))]), ''];

// 1. New projects: from what year does starting in Rust win?
out.push('## 1. New projects: from what year is Rust the cheaper start?', '',
  'Expected discounted lifetime cost (build, run, maintain, security) over a lognormal spread of outcomes, early ' +
  'shutdown included, computed exactly rather than sampled. Rust from day one is compared with the best of: build in ' +
  'the usual language, build it with the hot 20% in Rust, or build it and port later if it grows. A team *new* to Rust ' +
  'pays a human ramp and, while people still review agent code, an unfamiliar-language review penalty that fades by ' +
  `${TRENDS.review_end.base}.`, '',
  ...head(['Project', 'usual lang', 'fast, new team', 'fast, experienced', 'slow, new team', 'slow, experienced']));
const adv = new Map<string, number[]>();
for (const [k, p] of Object.entries(PROJECTS)) {
  const cells: string[] = [];
  for (const band of ['fast', 'slow'] as const) for (const newTeam of [true, false]) {
    const a = STARTS.map(y => rustNowAdvantage(projectCosts(P, { ...p, newTeam }, 'rust', y, BANDS[band])));
    adv.set(`${k}/${band}/${newTeam}`, a);
    cells.push(when(firstStart(y => a[STARTS.indexOf(y)])));
  }
  out.push(row([p.desc, p.lang, ...cells]));
}
const mixYear = (band: string) => when(firstStart(y => { const i = STARTS.indexOf(y);
  return Object.entries(PROJECTS).reduce((s, [k, p]) => s + p.share * adv.get(`${k}/${band}/true`)![i], 0); }));
const mix = Object.values(PROJECTS).map(p => `${p.desc} ${pct(p.share)}`).join(', ');
out.push('', `Weighted over a typical mix of new projects (${mix}), team new to Rust: Rust-by-default wins from ` +
  `**${mixYear('fast')}** (fast) / **${mixYear('slow')}** (slow).`, '',
  `### Cost of each strategy, started ${NOW_LABEL}, fast band, team new to Rust`, '',
  ...head(['Project', 'usual lang', 'Rust now', 'hybrid (20% Rust)', 'usual, port later', 'best']));
for (const p of Object.values(PROJECTS)) {
  const r = projectCosts(P, p, 'rust', NOW, BANDS.fast);
  out.push(row([p.desc, money(r.L), money(r.T_now), money(r.hybrid), money(r.L_port_later), bestStrategy(r)]));
}
out.push('');

// 2. How sure? Random draws over every input's range; one-at-a-time swings for the hardest case.
const draws = drawParams(N, 1), CHECK = [NOW, 2027.5, 2028, 2029];
out.push('## 2. How sure? Chance Rust from day one is cheapest', '',
  `${N} draws, every input from a triangular distribution over its range (fast band, team new to Rust). ` +
  'Ranges are right-skewed, so the mean draw is less favourable than the base case.', '',
  ...head(['Project', ...CHECK.map(y => y === NOW ? NOW_LABEL : when(y))]));
for (const p of Object.values(PROJECTS))
  out.push(row([p.desc, ...CHECK.map(y => pct(draws.filter(D => rustNowAdvantage(projectCosts(D, p, 'rust', y, BANDS.fast)) > 0).length / N))]));
const SKIP = new Set(['reg_penalty_c', 'dual_run', 'realizability', 'port_frac', 'team_size']);
const t = tornado(D => 100 * rustNowAdvantage(projectCosts(D, PROJECTS.internal_service, 'rust', 2028, BANDS.fast)),
  name => name.includes('.') ? /^(python|rust)\./.test(name) : !SKIP.has(name));
const sgn = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
out.push('', '### What could flip it: internal Python service started in 2028, team new to Rust', '',
  `Base Rust-from-day-one saving: **${sgn(t.base)}** of lifetime cost. Each row moves one input to its low and high ` +
  'value; negative means Python would be cheaper.', '', ...head(['Input', 'low → saving', 'high → saving']),
  ...t.rows.slice(0, 12).map(r => row([r.name, `${r.low} → ${sgn(r.atLow)}`, `${r.high} → ${sgn(r.atHigh)}`])), '');

// 3. Existing services: the bill per KLOC above which porting pays, by year.
const refSvc = (lang: LangName, shape: keyof typeof SHAPES, newTeam = true): Service =>
  ({ ...REF, ...SHAPES[shape], lang, tgt: 'rust', spend: 0, newTeam });
const thr = (band: Pace, lang: LangName, shape: keyof typeof SHAPES) => YEARS.map(y => breakeven(P, refSvc(lang, shape), y, band) / REF.kloc);
out.push('## 3. Existing services: the porting threshold falls as agents take over', '',
  'Annual attributable infra spend per KLOC above which porting to Rust has positive expected value (best partial or ' +
  `full port). Reference service: ${REF.kloc} KLOC, ${REF.life} years left, ${pct(REF.growth)} spend growth, team new ` +
  'to Rust, fast band.', '', ...head(['Source', 'Shape', ...EVERY2.map(String)]));
for (const src of SOURCES) for (const shape of Object.keys(SHAPES) as (keyof typeof SHAPES)[])
  out.push(row([src, shape, ...thr(BANDS.fast, src, shape).filter((_, i) => i % 2 === 0).map(money)]));
out.push('', 'Slow band, mixed workload: ' + SOURCES.map(src => { const v = thr(BANDS.slow, src, 'mixed');
  const now = breakeven(P, refSvc(src, 'mixed'), NOW, BANDS.slow) / REF.kloc;
  return `${src} ${money(now)} now → ${money(v.at(-1)!)} in ${YEARS.at(-1)}`; }).join('; ') + '.', '');

const geom = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1)));
const java = refSvc('java', 'mixed'), perK = geom(500, 200_000, 160);
out.push('### How much to port: Java service, mixed workload, fast band', '',
  ...head(['Year', 'start porting the hot path above', 'port everything above']));
for (const y of [2022, NOW, 2030]) {
  const [xs] = bestShareAt(P, java, perK.map(s => s * REF.kloc), y, BANDS.fast);
  const any = perK.find((_, i) => xs[i] > 0), full = perK.find((_, i) => xs[i] >= 1);
  out.push(row([y === NOW ? NOW_LABEL : y, any ? money(any) : 'never', full ? money(full) : 'never']));
}
const PATH = ['leave it alone', 'hot path', 'all of it'];
const pathAt = (band: Pace, y: number) => { const [[x]] = bestShareAt(P, java, [13_000 * REF.kloc], y, band); return PATH[x >= 1 ? 2 : x > 0 ? 1 : 0]; };
out.push('', '### Which path is yours, by year you decide', '',
  'Java core API at $13k per KLOC per year: ' + (['fast', 'slow'] as const).flatMap(b =>
    [2022, 2024, 2026, 2028, 2030, 2034].map(y => `${b} ${y}: ${pathAt(BANDS[b], y)}`)).join('; '), '');

// 4. Example services.
const svcs = Object.entries(SERVICES).map(([k, s]) => [k, s] as const);
const asSvc = (s: typeof SERVICES[string], tgt: LangName): Service => ({ ...s, tgt, newTeam: true });
out.push(`## 4. Example services, port to Rust started ${NOW_LABEL} (fast band, team new to Rust)`, '',
  ...head(['Service', '$/KLOC/yr', 'Rust full', 'Rust best (share)', 'in 2022 (share)', 'C best (share)']));
for (const [, s] of svcs) {
  const best = (tgt: LangName, y: number) => { const [x, v] = bestPort(P, asSvc(s, tgt), y, BANDS.fast); return x ? `${money(v)} (${pct(x)})` : "don't port"; };
  out.push(row([s.desc, money(s.spend / s.kloc), money(portNpv(P, asSvc(s, 'rust'), 1, NOW, BANDS.fast)),
    best('rust', NOW), best('rust', 2022), best('c', NOW)]));
}
out.push('', '### Where the value comes from (best Rust port)', '',
  ...head(['Service', 'share', 'infra', 'security', 'maint', 'bilingual', 'port labor', 'dual run', 'escaped defects', 'failure risk', '**E[NPV]**']));
for (const [k, s] of svcs) {
  const x = bestPort(P, asSvc(s, 'rust'), NOW, BANDS.fast)[0] || 1, v = portValue(P, asSvc(s, 'rust'), x, NOW, BANDS.fast);
  out.push(row([k, pct(x), ...[v.infra, v.security, v.maint, v.bilingual, v.port_labor, v.dual_run, v.escaped_defects, v.failure_risk].map(money), `**${money(v.total)}**`]));
}
out.push('', `### Chance the best port pays (${N} draws; share re-optimised in each draw)`, '',
  ...head(['Service', 'P(port pays)', 'median best E[NPV]', '10th pct', '90th pct', 'median share']));
for (const [k, s] of svcs) {
  const r = draws.map((D: Params) => bestPort(D, asSvc(s, 'rust'), NOW, BANDS.fast));
  const vals = r.map(b => b[1]);
  out.push(row([k, pct(vals.filter(v => v > 0).length / N), money(quantile(vals, 0.5)), money(quantile(vals, 0.1)),
    money(quantile(vals, 0.9)), pct(quantile(r.map(b => b[0]), 0.5))]));
}
out.push('');

const dir = new URL('./output/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('results.md', dir), out.join('\n'));
console.log(out.join('\n'));
