// Every number the model uses, with a range and where it should come from.
// The one source of inputs: the pages, the report and the tests all read this file.
//
// Version 2: code is increasingly written (and ported) by agents. Human effort shrinks to
// specification, review and operation; what is left of each language's cost is how hard its code
// is to check and keep correct.
//
// status: placeholder = a reasoned guess, no source yet; recalled = recalled from a known source,
// not yet checked against it; verified = checked against the cited source (none yet).

export type Status = 'placeholder' | 'recalled' | 'verified';
export type Input = { base: number; low: number; high: number; unit: string; source: string; status?: Status };

const I = (base: number, low: number, high: number, unit: string, source: string, status: Status = 'placeholder'): Input =>
  ({ base, low, high, unit, source, status });

// ---------------------------------------------------------------------------------------------
// Global economics (values as of 2026; year.ts moves some of them by year)
// ---------------------------------------------------------------------------------------------
export const GLOBAL = {
  discount_rate: I(0.08, 0.05, 0.12, '/yr', 'typical enterprise hurdle rate'),
  eng_rate: I(110, 80, 160, '$/h loaded', 'US senior engineer, ~$200k loaded / 1800h'),
  h_new: I(250, 120, 500, 'h/KLOC', 'human-era effort to build 1 KLOC of finished, tested code, Java-equivalent'),
  maint_frac: I(0.15, 0.10, 0.25, 'x build effort /yr', 'annual maintenance as share of build'),

  // Human-era rewrite record (applies to the share of work humans still do)
  port_frac: I(0.5, 0.3, 0.8, 'x build effort', 'human port effort vs green build: requirements and tests exist'),
  overrun_human: I(1.5, 1.3, 2.0, 'x estimate', 'rewrite overrun; estimation literature; see reports/Agent code checking cost evidence.md'),
  p_fail_human: I(0.17, 0.10, 0.30, 'probability', 'rewrite abandonment; Standish CHAOS 2020: 19% of projects failed; see reports/Agent code checking cost evidence.md'),
  sunk: I(0.6, 0.3, 0.9, 'share of port cost', 'spent before abandonment'),

  // Agent era (applies to the share of work agents do)
  resid_build: I(0.15, 0.08, 0.35, 'x human-era hours', 'human hours left per KLOC when agents write new code: spec, review gates, ops'),
  resid_port: I(0.08, 0.03, 0.20, 'x human-era build hours',
    'human hours left per KLOC ported by agents: review gates, differential-test triage, cutover. Translation alone ~0.01-0.05x (Rustine) but only 62-92% equivalent; closing the gap unmeasured. see reports/Agent code checking cost evidence.md'),
  agent_cost_kloc: I(150, 30, 1000, '$/KLOC', 'agent compute per KLOC written or ported, retries included'),
  overrun_agent: I(1.3, 1.1, 2.0, 'x estimate', 'no published agent-port overrun data (survivorship); see reports/Agent code checking cost evidence.md'),
  p_fail_agent: I(0.03, 0.01, 0.10, 'probability at oracle 0.9; scales with (1-oracle)/0.1',
    'abandonment of a decomposed agentic port with contracts and differential tests at the seams; field guide E2E = a^K, calibrated on METR not porting'),
  lang_slice: I(0.25, 0.15, 0.35, 'share of checking effort',
    'share of agent-code defects a compiler or type checker can catch (Tambon et al. ~30%, Pyright 16-30%, Gao et al. 15%); the rest is behavioural. see reports/Agent code checking cost evidence.md'),
  port_defects_kloc: I(5.0, 2.0, 15.0, 'defects/KLOC',
    'behaviour differences in a port before acceptance testing; independent re-test of LLM C-to-Rust ports found 160 defects in 11 translations. see reports/Agent code checking cost evidence.md'),
  oracle: I(0.9, 0.7, 0.98, 'share',
    'share of port defects caught by tests and differential running against the old system; drives escaped defects and agent-port failure'),
  escape_cost: I(4000, 1000, 20000, '$ per defect', 'find, fix and incident cost of a defect found in production'),
  rust_review_penalty: I(0.3, 0.1, 0.6, 'x residual effort',
    'extra human review/ops effort on a language the team is new to, while humans still review agent code (fades by the review_end year)'),

  dual_run: I(0.25, 0.1, 0.75, 'yr of double infra', 'parallel running during cutover'),
  realizability: I(0.7, 0.4, 0.95, 'share', 'share of theoretical compute saving released as cash; FinOps data'),
  realizability_new: I(0.9, 0.7, 1.0, 'share', 'greenfield is sized natively, little stranded capacity'),
  ramp: I(0.5, 0.2, 1.0, 'extra effort at t=0', 'humans new to Rust; Google Rust adoption reports'),
  ramp_halflife: I(0.5, 0.25, 1.0, 'yr', 'time for the human ramp penalty to halve'),
  bilingual: I(0.15, 0.05, 0.30, 'x source maint /yr at 100% exposure', 'FFI, two toolchains, two skill sets; scales with sqrt(share in the second language)'),
  hotspot_a: I(0.3, 0.15, 0.6, 'exponent', 'porting x of code captures x^a of language-bound CPU; profiling data'),
  hotspot_a_mem: I(0.8, 0.5, 1.0, 'exponent', 'memory is spread more evenly than CPU: x^a_mem of heap savings'),
  hybrid_share: I(0.2, 0.1, 0.3, 'share', 'share of a new project written in Rust from day one, hybrid strategy'),
  port_fixed_h: I(80, 30, 300, 'h per port', 'one-off human setup for any port: toolchain, CI, build, FFI or service boundary (agents take this over, so it halves)'),
  // Human work agents do not remove (human.ts). See reports/Agent code checking cost evidence.md.
  port_floor_h: I(160, 80, 480, 'h per port',
    'people\'s hours per port that do not fall as agents improve: change approval and cutover sign-off, security and compliance review, ops readiness and on-call handover, staged-rollout approvals, downstream retesting. Paced by people, not agents (Anthropic Messages API port, British Airways/AWS Transform, Google migrations); no source gives hours'),
  oracle_h_kloc: I(10, 4, 30, 'h/KLOC at no tests',
    'people\'s hours per KLOC to build the tests and differential harness that oracle assumes, where none exist: deciding what correct behaviour is. Tests ~25-40% of build effort (recalled), humans keep ~0.15 of it with agents writing the tests'),
  test_gap: I(0.5, 0.0, 1.0, 'share', 'share of a service\'s behaviour with no usable tests or shadow traffic; per service when known'),
  team_size: I(4, 2, 8, 'engineers', 'porting team'),
  reg_penalty_c: I(0.0, 0.0, 60.0, '$/KLOC/yr', 'regulatory/insurance cost of new memory-unsafe code (speculative)'),
};

// ---------------------------------------------------------------------------------------------
// Languages. cpu and mem: production-adjusted cost per unit of work, C = 1.
// prod: human hours per unit of functionality, experienced team, Java = 1.0.
// lang_defect: relative rate of the language-dependent defect classes (type, API, memory,
//   concurrency, undefined behaviour) that reach human checking in agent code, Java = 1.0. Only the
//   lang_slice share of checking effort depends on it; the rest (behaviour, edge cases, misread
//   specs) costs the same in any language. year.ts derives agent = (1 - lang_slice) + lang_slice * lang_defect.
// sec: expected security-defect cost per KLOC-year at exposure 1.
// prem: salary premium in 2026 over the enterprise's baseline engineer.
// ---------------------------------------------------------------------------------------------
type LangInputs = { cpu: Input; mem: Input; prod: Input; lang_defect: Input; sec: Input; prem: Input };
const base0 = I(0, 0, 0, 'share', 'baseline');

export const LANG: Record<LangName, LangInputs> = {
  c: {
    cpu: I(1.0, 1.0, 1.0, 'rel', 'reference'),
    mem: I(1.0, 1.0, 1.0, 'rel', 'reference'),
    prod: I(1.5, 1.2, 2.2, 'rel Java', 'manual memory, more code per feature'),
    lang_defect: I(2.6, 1.8, 5.0, 'rel Java', 'LLM C: 4.13 security findings/KLOC vs 2.83 Python; memory CWEs only in C; UB passes the compiler. see reports/Agent code checking cost evidence.md'),
    sec: I(300, 80, 1500, '$/KLOC/yr', 'memory-safety share of CVEs (~70%, Microsoft/Chromium); breach cost data'),
    prem: I(0.0, -0.05, 0.10, 'share', 'salary surveys'),
  },
  rust: {
    cpu: I(1.05, 1.0, 1.2, 'rel C', 'Pereira et al. time 1.04', 'recalled'),
    mem: I(1.1, 1.0, 1.5, 'rel C', 'Pereira et al. memory ~1.5'),
    prod: I(1.1, 0.9, 1.5, 'rel Java', 'Google: Rust teams about as productive as Go teams'),
    lang_defect: I(0.6, 0.3, 1.0, 'rel Java', 'compiler catches type/API/memory/concurrency defects; top SWE-bench Multilingual resolve rate; assumes forbid(unsafe_code). see reports/Agent code checking cost evidence.md'),
    sec: I(30, 5, 100, '$/KLOC/yr', 'Android memory-safety vuln decline with Rust'),
    prem: I(0.08, 0.0, 0.20, 'share', 'salary surveys'),
  },
  go: {
    cpu: I(2.0, 1.3, 3.0, 'rel C', 'Pereira et al. time 2.83 as high'),
    mem: I(1.8, 1.1, 3.0, 'rel C', 'GC headroom'),
    prod: I(0.95, 0.8, 1.1, 'rel Java', ''),
    lang_defect: I(1.0, 0.7, 1.5, 'rel Java', 'typed but weak agentic resolve rates (SWE-bench Multilingual 31%). see reports/Agent code checking cost evidence.md'),
    sec: I(40, 10, 150, '$/KLOC/yr', 'memory safe; non-memory defect classes remain'),
    prem: base0,
  },
  java: {
    cpu: I(1.8, 1.2, 2.5, 'rel C', 'Pereira et al. time 1.89'),
    mem: I(4.0, 2.0, 6.0, 'rel C', 'Pereira et al. memory ~6 as high; heap headroom'),
    prod: I(1.0, 1.0, 1.0, 'rel Java', 'reference'),
    lang_defect: I(1.0, 0.7, 1.3, 'rel Java', 'reference'),
    sec: I(40, 10, 150, '$/KLOC/yr', ''),
    prem: base0,
  },
  csharp: {
    cpu: I(1.8, 1.2, 3.0, 'rel C', 'Pereira et al. time 3.14 as high'),
    mem: I(3.0, 1.5, 5.0, 'rel C', ''),
    prod: I(0.95, 0.8, 1.1, 'rel Java', ''),
    lang_defect: I(1.0, 0.7, 1.3, 'rel Java', ''),
    sec: I(40, 10, 150, '$/KLOC/yr', ''),
    prem: base0,
  },
  node: {
    cpu: I(3.5, 1.8, 6.5, 'rel C', 'Pereira et al. JS time 6.52 as high'),
    mem: I(4.0, 2.0, 6.0, 'rel C', 'Pereira et al. JS memory 4.59'),
    prod: I(0.8, 0.6, 1.0, 'rel Java', ''),
    lang_defect: I(1.4, 1.0, 2.0, 'rel Java', 'errors surface at run time; JS/TS 35% on SWE-bench Multilingual. see reports/Agent code checking cost evidence.md'),
    sec: I(50, 10, 200, '$/KLOC/yr', 'dependency supply-chain exposure'),
    prem: base0,
  },
  python: {
    cpu: I(25, 8, 70, 'rel C', 'Pereira et al. time 71.9 as high; native libs pull real services down'),
    mem: I(3.0, 1.5, 5.0, 'rel C', 'Pereira et al. memory 2.8'),
    prod: I(0.75, 0.5, 1.0, 'rel Java', 'fast for humans to write and read'),
    lang_defect: I(1.2, 0.9, 1.8, 'rel Java', 'type checkers would catch 16-30% of LLM Python defects; tests carry the check. see reports/Agent code checking cost evidence.md'),
    sec: I(40, 10, 150, '$/KLOC/yr', ''),
    prem: base0,
  },
};

// ---------------------------------------------------------------------------------------------
// Trends by calendar year. The AI pace itself (agent share and the halving times) is in pace.ts.
// ---------------------------------------------------------------------------------------------
export const TRENDS = {
  review_end: I(2028.5, 2027.5, 2030.0, 'year',
    'after this, humans no longer find bugs in frontier agent code by reading it, so unfamiliarity with Rust stops costing review effort (author\'s estimate)'),
  prem_decay: I(0.10, 0.0, 0.25, '/yr', 'Rust salary premium decline as supply grows'),
};

// Which global inputs each halving time (pace.ts) moves.
export const DECAY = {
  halve_compute: ['agent_cost_kloc'],          // agent compute per KLOC; price per unit of capability has fallen ~10x/yr or faster (Epoch AI, recalled)
  halve_review: ['resid_port', 'port_fixed_h'],  // human hours per ported KLOC and per port; tracks agent reliability
  halve_defects: ['port_defects_kloc', 'oracle_h_kloc'],  // port defects per KLOC that reach testing; people's hours to pin down correct behaviour
  halve_dual_run: ['dual_run'],                // years of side-by-side running at cutover
} as const satisfies Record<string, readonly GlobalName[]>;

// Workload shapes: compute = share of the bill that is servers; mem_bound = share of fleet sizing
// set by memory, not CPU; f = share of CPU (and heap) in the service's own code, not native libs,
// kernel or I/O; fmem = share of memory held by the service's own code, when it differs from f
// (near 1 for a managed-runtime heap).
export type Workload = { compute: number; mem_bound: number; f: number; fmem?: number };
export const SHAPES: Record<ShapeName, Workload> = {
  cpu_bound: { compute: 0.8, mem_bound: 0.2, f: 0.7 },
  mixed: { compute: 0.6, mem_bound: 0.4, f: 0.5 },
  io_bound: { compute: 0.5, mem_bound: 0.3, f: 0.2 },
  memory_bound: { compute: 0.7, mem_bound: 0.75, f: 0.4, fmem: 0.9 },   // servers sized by RAM: caches, sessions, big heaps
};

// Existing services (port question). All placeholder archetypes.
//   spend: attributable infra $/yr today; exposure: 1 = internet-facing, untrusted input; 0 = isolated batch
export type ServiceInputs = Workload & { desc: string; lang: LangName; kloc: number; spend: number; exposure: number; life: number; growth: number };
export const SERVICES: Record<string, ServiceInputs> = {
  py_data_service: { desc: 'Python CPU-heavy data processing service', lang: 'python', kloc: 30, spend: 800_000, compute: 0.8, mem_bound: 0.3, f: 0.6, exposure: 0.5, life: 6, growth: 0.15 },
  java_core_api: { desc: 'Java high-throughput customer API', lang: 'java', kloc: 150, spend: 2_000_000, compute: 0.6, mem_bound: 0.5, f: 0.7, exposure: 1.0, life: 8, growth: 0.10 },
  java_batch_etl: { desc: 'Java batch ETL', lang: 'java', kloc: 80, spend: 1_200_000, compute: 0.85, mem_bound: 0.6, f: 0.5, exposure: 0.1, life: 6, growth: 0.10 },
  node_gateway: { desc: 'Node API gateway / BFF', lang: 'node', kloc: 40, spend: 300_000, compute: 0.7, mem_bound: 0.4, f: 0.6, exposure: 1.0, life: 5, growth: 0.10 },
  go_microservice: { desc: 'Go I/O-bound microservice', lang: 'go', kloc: 20, spend: 60_000, compute: 0.5, mem_bound: 0.3, f: 0.3, exposure: 1.0, life: 5, growth: 0.05 },
  py_internal_tool: { desc: 'Python internal CRUD tool', lang: 'python', kloc: 15, spend: 10_000, compute: 0.4, mem_bound: 0.3, f: 0.2, exposure: 0.2, life: 5, growth: 0.0 },
};

// New server-side projects where Rust/C is a workable alternative.
//   spend_median, spend_sigma: lognormal mature spend if the project survives
//   p_kill: probability it is shut down at year 2; ramp_years: years to reach mature spend
//   share: weight in a typical mix of new projects
export type ProjectInputs = Workload & { desc: string; lang: LangName; kloc: number; spend_median: number; spend_sigma: number;
  p_kill: number; ramp_years: number; exposure: number; life: number; share: number };
export const PROJECTS: Record<string, ProjectInputs> = {
  internal_service: { desc: 'Internal business service', lang: 'python', kloc: 10, spend_median: 15_000, spend_sigma: 1.0, p_kill: 0.3, ramp_years: 1, compute: 0.5, mem_bound: 0.3, f: 0.3, exposure: 0.3, life: 6, share: 0.45 },
  customer_api: { desc: 'Customer-facing API', lang: 'java', kloc: 40, spend_median: 150_000, spend_sigma: 1.2, p_kill: 0.25, ramp_years: 2, compute: 0.6, mem_bound: 0.5, f: 0.6, exposure: 1.0, life: 8, share: 0.30 },
  data_pipeline: { desc: 'Data / stream processing pipeline', lang: 'python', kloc: 25, spend_median: 300_000, spend_sigma: 1.3, p_kill: 0.2, ramp_years: 2, compute: 0.8, mem_bound: 0.3, f: 0.5, exposure: 0.2, life: 7, share: 0.15 },
  infra_component: { desc: 'Infrastructure component (proxy, queue, storage)', lang: 'go', kloc: 60, spend_median: 1_000_000, spend_sigma: 1.0, p_kill: 0.15, ramp_years: 2, compute: 0.8, mem_bound: 0.4, f: 0.7, exposure: 1.0, life: 10, share: 0.10 },
};

// Shares of a service a partial port may take.
export const X_GRID = [0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.7, 1.0];

// ---------------------------------------------------------------------------------------------
// Values: the numbers the model runs on, one per input.
// ---------------------------------------------------------------------------------------------
export type LangName = 'c' | 'rust' | 'go' | 'java' | 'csharp' | 'node' | 'python';
export type ShapeName = 'cpu_bound' | 'mixed' | 'io_bound' | 'memory_bound';
export type GlobalName = keyof typeof GLOBAL;
export type Globals = Record<GlobalName, number>;
export type LangValues = Record<keyof LangInputs, number>;
export type Trends = Record<keyof typeof TRENDS, number>;
export type Params = { G: Globals; L: Record<LangName, LangValues>; T: Trends; DECAY: typeof DECAY;
  SHAPES: typeof SHAPES; PROJECTS: typeof PROJECTS; X: number[] };

const pick = <K extends string>(o: Record<K, Input>, f: (i: Input, name: string) => number) =>
  Object.fromEntries(Object.entries<Input>(o).map(([k, i]) => [k, f(i, k)])) as Record<K, number>;

// The model's values. By default each input's base; `f` picks another value per input (a draw, a
// low or high end), and gets the input and its name ('eng_rate', 'rust.prem', 'review_end').
export function params(f: (i: Input, name: string) => number = i => i.base): Params {
  const L = {} as Record<LangName, LangValues>;
  for (const n of Object.keys(LANG) as LangName[]) L[n] = pick(LANG[n], (i, k) => f(i, `${n}.${k}`));
  return { G: pick(GLOBAL, f), L, T: pick(TRENDS, f), DECAY, SHAPES, PROJECTS, X: X_GRID };
}
