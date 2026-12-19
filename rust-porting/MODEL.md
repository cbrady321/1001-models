# How the Rust porting model works

*For an engineer or analyst who wants to check the model's results or change it, and needs to know what it computes, from what, and where each piece lives. Written against the TypeScript in `model/` as of December 2026. The same modules run the report, the tests and, bundled, the published pages.*

## The idea in one paragraph

A service costs money in three ways: people write it, people check and maintain it, and servers run it. Python, Java, Node and Go won because people write them quickly, and people were the expensive part. The model adds one moving part: the **agent share** `s(year)`, the share of coding work agents do on their own. That share rises along a logistic curve set by one number, how often AI's reach doubles. As `s` rises, people's hours fall towards a small residual of checking and running, and that residual depends on how hard each language's code is to check. The server bill does not shrink with `s`. So the gap a faster language opens on servers stays put while the people costs that used to swamp it fall away. Every output is a dated answer to one question: in a given year, does a faster language's server saving outweigh what it costs to get there?

## The pieces

```mermaid
flowchart LR
  A[inputs.ts<br/>every input: base, range, source] --> Y[year.ts: atYear<br/>inputs as seen in a year]
  D[pace.ts: doubling time D] --> Y
  Y --> U[cost.ts: unitCost<br/>$ per KLOC of build work]
  Y --> S[saving.ts: savingShare<br/>share of server bill cut]
  U --> N[port.ts: portValue<br/>value of porting share x]
  S --> N
  N --> B[port.ts: breakeven<br/>the bar]
  N --> W[timing.ts: portTiming<br/>first and best start]
  W --> F
  S --> T[language tax]
  U --> P[project.ts: projectCosts<br/>new-project strategies]
  S --> P
  N --> F[facade.ts: PathModel<br/>what the pages call]
  P --> F
```

| Concept | Code name | What it is responsible for |
|---|---|---|
| Inputs | `GLOBAL`, `LANG`, `TRENDS`, `SHAPES`, `PROJECTS`, `SERVICES` in `inputs.ts`; `params(pick)` | Every number, as `I(base, low, high, unit, source, status)`. Nothing else holds a constant. `params()` gives the base values as one object `P`; the draws pass another `pick`. |
| Pace | `pace(months, costsFall)` in `pace.ts` | Turns doubling time D into the agent-share curve and four halving times. |
| Year view | `atYear(P, year, pace)` in `year.ts` | Copies the inputs and moves the ones that change with time. The only place time enters the inputs. |
| Unit cost | `unitCost(lang, year, t, newTeam)` in `cost.ts` | Dollars per 1,000 lines of build-equivalent work in one language in one year. |
| Saving share | `savingShare(...)` in `saving.ts` | Share of the server bill a move to the target language removes. Does not change with time. |
| Port value | `portValue` / `portNpv(P, svc, x, year, pace)` in `port.ts` | Expected present value of porting share `x` of a service, started in `year`, with or without the breakdown. |
| The bar | `breakeven(P, svc, year, pace, partial)` in `port.ts` | Lowest yearly bill at which a port is worth doing. |
| New projects | `projectCosts(P, proj, tgt, year, pace)` in `project.ts` | Expected lifetime cost of four ways to build a new service. |
| When to port | `portTiming(P, svc, retire, pace, partial)` in `timing.ts` | For a service retired on a fixed date: the first start month at which a port pays, and the start month at which it is worth most in today's money. |
| Pages | `PathModel(P)` in `facade.ts` | The handful of functions the pages call, with the inputs bound. |

## Time: the agent share and what it drives

One number, the doubling time D (in years: 2.8 months is `D = 0.233`, today's measured pace; 12 months is the slowdown case), sets the whole timeline.

**Agent share.** Logistic in calendar year:

```
s(year) = 1 / (1 + exp(-k · (year − mid)))
mid = NOW − D · log2(T99 / MED)        T99 ≈ 6.4 h at NOW = 2026.96, MED = 35 min
k   = 2 · ln 9 / (8 · D)                  10% → 90% takes 8 doublings
```

The level is anchored on measurement ("Past the ceiling", thousandandone.substack.com): in January 2026 (2026.04) the largest piece of well-split work the best agents finished with 99% reliability was 25 minutes, and it doubles every 2.8 months. Carried forward at that pace to NOW (December 2026, 2026.96) the 99% horizon is about 6.4 hours, and both pace bands branch from NOW: the slow band assumes progress slows from today, not from January. Work splits into tasks with a median of 35 minutes. `s` passes 50% when the 99% horizon reaches the median task, so in the fast band it passed in early 2026 and agents do about 87% of the work today. *Established* in `pace.ts`. The 25 minutes and its date are the author's; the paper's text does not state them. `LEGACY_ANCHOR` (0.4 h in November 2026) is kept only so `test/check.ts` can compare against the recorded reference values.

At D = 2.8 months: `s` is 87% at NOW, 88% at the start of 2027 and 99% at the start of 2028; if AI slows (D = 12 months) it is still 87% at NOW but only 92% at the start of 2028 (*verified*, `agentShare`).

**Halvings.** Four costs a port incurs also fall, each halving on a schedule tied to D:

| Halving | Every | Moves (`DECAY`) |
|---|---|---|
| `halve_compute` | D | `agent_cost_kloc`: agent compute per KLOC |
| `halve_review` | 2D | `resid_port`, `port_fixed_h`: people's hours per ported KLOC, and the per-port toolchain and boundary work |
| `halve_defects` | 4D | `port_defects_kloc`, `oracle_h_kloc`: defects a port introduces, and the hours to build the tests that catch them |
| `halve_dual_run` | 4D | `dual_run`: years of running old and new side by side |

`f = 0.5 ** (max(year − from, 0) / h)`, where `from` is NOW (December 2026): the inputs describe costs as measured in late 2026, so the halvings count from then, not from January. Before December 2026 the inputs stand as written. `pace(months, false)` sets every halving time to 0, which freezes these costs at today's prices. `test/check.ts` passes `from = 2026` to reproduce the recorded reference values.

**Two terms that do not follow D.**
- The **unfamiliar-language review penalty** (`rust_review_penalty`, 0.3) fades in a straight line from 2026 to `review_end` (mid-2028), on the reasoning that after that people stop finding bugs in agent code by reading it. It is a fixed date, not tied to D, so a slowdown does not stretch it.
- The **Rust salary premium** (`prem`, 8% in 2026) falls 10% a year, capped at 25%.

**Checking cost per language.** Fixed unless `close_c` is set (below):

```
agent = (1 − lang_slice) + lang_slice · lang_defect      lang_slice = 0.25
```

Three quarters of checking is behavioural and costs the same in any language. A quarter is the defect classes a compiler or type checker could catch, scaled by the language's rate (Java = 1). With base values: Rust 0.90, Java, Go and C# 1.00, Python 1.05, Node 1.10, C 1.40. This one multiplier is the whole of "Rust is cheaper to check"; the rest of the model's Rust advantage is servers.

## Unit cost: what a KLOC of work costs in a year

```
hours = h_new · ((1 − s) · prod  +  s · resid_build · agent)
$     = hours · eng_rate · (1 + prem)  +  s · agent_cost_kloc · agent
```

`h_new` = 250 hours per KLOC (human-era, Java), `eng_rate` = $110/h (range $80–160; a fully loaded senior US engineer, about $200,000 a year over 1,800 hours), `resid_build` = 0.15. The human part uses the language's productivity (`prod`: Python 0.75, Java 1.0, Rust 1.1, C 1.5); the agent part uses its checking cost. As `s` rises, weight moves from `prod`, where Python wins, to `agent`, where Rust wins. A team new to Rust pays a ramp on `prod` (50% extra, halving every 6 months) and the review penalty on `agent`.

Yearly maintenance of a service is `maint_frac` (15%) × KLOC × unit cost.

## Saving share: what the language costs on servers

Amdahl's law applied to cost. A service is described by `compute` (share of the bill that is instances), `mem_bound` (share of fleet sizing set by memory), `f` (share of CPU in the service's own code rather than libraries, kernel or I/O) and optionally `f_mem` (the same for memory).

```
f_cpu = f · x^0.3          f_mem = f_mem · x^0.8       (x = share of code ported)
r_cpu = (1 − f_cpu) + f_cpu · cpu[tgt] / cpu[src]
r_mem = (1 − f_mem) + f_mem · mem[tgt] / mem[src]
share = compute · ((1 − mem_bound)(1 − r_cpu) + mem_bound (1 − r_mem)) · realizability
```

- The exponents encode hot spots: porting 20% of the code captures 62% of the CPU saving but only 28% of the memory saving.
- `cpu` and `mem` are relative to C = 1. Python's CPU is 25 (the benchmark figure is 72; native libraries pull real services down), Java's memory is 4, Rust's are 1.05 and 1.1.
- `realizability` is 0.7 for an existing service (not every freed core becomes cash) and 0.9 for a new one, sized from the start.

The workload presets (`SHAPES`) and the resulting dollars per $100 of servers, porting all of it to Rust:

| Workload | compute, mem_bound, f, f_mem | Python | Node | Java | C# | Go |
|---|---|---|---|---|---|---|
| CPU-heavy | 0.8, 0.2, 0.7 | 35 | 28 | 19 | 18 | 18 |
| Memory-heavy | 0.7, 0.75, 0.4, 0.9 | 26 | 27 | 26 | 23 | 15 |
| Mixed | 0.6, 0.4, 0.5 | 17 | 15 | 11 | 11 | 9 |
| Mostly waiting | 0.5, 0.3, 0.2 | 6 | 5 | 4 | 3 | 3 |

**Language tax** is this share as money per line: `bill × share ÷ KLOC`, in dollars per 1,000 lines a year (`M.tax`). A Java memory-heavy service of 80 KLOC on $400k a year: 400,000 × 0.26 ÷ 80 = $1,300.

## Port value

`portNpv` returns the expected present value, at the start of `year`, of porting share `x` of a service. Every term is priced with the inputs of the start year, except maintenance, which uses each later year's.

**Cost, paid up front:**

```
hours  = x · KLOC · h_new · ((1 − s) · port_frac · overrun_human · prod'  +  s · resid_port · overrun_agent · agent')
         + port_fixed_h  +  port_floor_h  +  x · KLOC · test_gap · oracle_h_kloc
labour = hours · eng_rate · (1 + prem)  +  s · x · KLOC · agent_cost_kloc · agent'
cost   = labour + dual_run · bill · x
```

People port at the old rewrite record (half the build effort, 50% overrun); agents leave `resid_port` (8% of build hours in 2026, falling with `halve_review`) with a 30% overrun. `prod'` and `agent'` carry the new-team ramp and review penalty.

Two human costs sit outside the agent share, in `human.ts` (`humanPortHours`); both are zero when `x = 0`:
- **The floor** (`port_floor_h`, 160 hours a port, range 80–480): sign-offs, security and compliance review, readiness for operations, staged rollout, retesting by the teams downstream. People do this however good agents get, so it never halves. *Assumed*: no source gives hours.
- **Building the tests** (`oracle_h_kloc`, 10 hours per KLOC at no tests, range 4–30, × `test_gap`, 0.5 by default, settable per service): the escaped-defect term assumes the side-by-side tests catch 90% of defects, and a service without such tests has to build them first. It falls on the `halve_defects` clock. *Assumed* from tests being about a quarter to two fifths of build effort, with people keeping about 15% of that work.

`port_fixed_h` (60 hours) is the per-port toolchain, CI, build and boundary work, which agents take over, so it halves. Triage of the differences the tests find stays inside `resid_port`.

**Escaped defects:** `x · KLOC · port_defects_kloc · (1 − oracle) · escape_cost`, discounted one year. Base: 5 defects per KLOC, 90% caught by tests and side-by-side running, $4,000 each that gets through.

**Yearly benefit,** for each year `t` of the service's remaining `life`, discounted at 8%:
- server saving: `bill · (1 + growth)^t · share`;
- security: `exposure · x · KLOC · (sec[src] − sec[tgt])`;
- maintenance: `x · (maint[src] − maint[tgt])`, which can be negative while the target is dearer to maintain;
- for a partial port, a bilingual cost of `0.15 · √x` of the source's maintenance (two toolchains, a boundary between them);
- for C only, `reg_penalty_c` per KLOC (0 in the base case).

Benefits start only as the port finishes: the port takes `D = hours ÷ (4 engineers × 1,600 h)` years, and year `t` counts `min(max(t − D, 0), 1)` of its benefit. A `life` that is not a whole number of years counts its last part year for its part.

**When to port** (`timing.ts`). With a fixed retirement date, waiting lowers the port's price but gives up a year of savings and a year off the end. `portTiming` tries every start month from now to a year before retirement, sets `life = retire − start` and grows the bill to the start date, and discounts each value back to now. The first month with a value above zero is when the port starts to pay; the month with the highest value is the best time (*proposed* rule of thumb from the six example services: about a year after it first pays). `partial` takes the best share at each start, not only a full port. The bar (`breakeven`) keeps `life` fixed as the start moves, so it never shortens.

**Abandonment.** The port fails with probability `p_fail = (1 − s) · 0.17 + s · 0.03` (people's rewrite record against a decomposed agent port with differential tests). A failed port loses 60% of its cost and gains nothing:

```
E[NPV] = (1 − p_fail) · (benefits − cost − escaped) − p_fail · 0.6 · cost
```

**Worked example** (*verified*, `portValue`): the Java memory-heavy service above, 80 KLOC, $400k a year, 6 years left, 10% growth, team new to Rust, today's pace.

| Term | Start 2027 | Start 2028 |
|---|---|---|
| Agent share | 88% | 99% |
| Port takes | 0.8 years | 0.2 years |
| Server saving | +$585k | +$649k |
| Port labor | −$591k | −$123k |
| Side-by-side running | −$97k | −$46k |
| Escaped defects | −$144k | −$68k |
| Maintenance, security, failure risk | +$1k | −$3k |
| **Expected value** | **−$247k** | **+$409k** |

In one year the port labor falls by four fifths: the agent share rises from 88% to 99%, and the halvings, which start in December 2026, cut what is left. The server saving barely moves. That asymmetry is the article's thesis in numbers.

## The bar

`E[NPV]` is linear in the bill: every benefit term that depends on the bill is proportional to it, and so is the side-by-side cost. So two evaluations, at bill 0 and bill $1M, give a line `a · bill + b`, and the bar is where it crosses zero:

```
breakeven bill = −b / a        (0 if b ≥ 0; infinite if a ≤ 0)
bar ($/KLOC/yr) = breakeven bill × share ÷ KLOC
```

This puts the bar in the same unit as the language tax: a service whose tax is above the bar is worth porting in full. The bar depends on everything except the bill. For the example service it is $1,995 in 2027 and $389 in 2028 at today's pace, $2,137 in 2027 if AI slows.

With `partial = true` the model tries every share in `X_GRID` (2% to 100%) and takes the lowest bar. That is the "busiest code" line. Because hot spots hold most of the CPU, the partial bar sits well below the full one for CPU-heavy work, less so for memory-heavy work.

**What makes the bar fall.** Mostly the agent share replacing people's rewrite hours. The four halvings add to it. With `pace(months, false)` (costs frozen at today's prices but agents still taking on more of the work), the example's bar falls from $2,072 in 2027 to about $1,100 from 2030 and stops there: the floor, the tests and the people's share that never goes to agents set it. The article states this as its caveat.

## Rust or C

The same `portNpv` with `tgt: 'c'`. C is the fastest on servers (CPU 1.0 against Rust's 1.05, memory 1.0 against 1.1), so it saves slightly more. It loses on the rest:
- checking: language defect rate 2.6× Java's against Rust's 0.6×, so 1.40 against 0.90;
- people: `prod` 1.5 against 1.1;
- security: $300 per KLOC per year at full exposure, against $30.

C overtakes Rust only where the server saving is large enough to cover those: above roughly a $5.2M yearly bill for mixed Java, or $1.2M for memory-heavy Go. *Verified* by the rust-or-c page; the crossover is sensitive to `c.lang_defect` (range 1.8 to 5.0) and `c.sec`.

**When C could take over (`close_c`, off by default).** Rust is the short path: nearly all of C's saving, with the compiler doing the safety checks. If agents get cheap enough at proving C safe, C's safety gap with Rust closes. `pace(months, costsFall, anchor, closeC)` sets `close_c = closeC · D`, the years for that gap to halve, and `atYear` then moves C's two safety inputs toward Rust's:

```
c.lang_defect(y) = rust.lang_defect + (c.lang_defect − rust.lang_defect) · f
c.sec(y)         = rust.sec         + (c.sec         − rust.sec)         · f      f = 0.5 ** ((y − 2026) / close_c)
```

and recomputes C's `agent`. Checking uses each year's value; security uses the value in the year the code is written, since bugs are baked in then. `prod` and `reg_penalty_c` are left alone: the first is human-era writing effort, and the second is regulation, which agents don't change. *Proposed*: nothing measures this pace, so the default is 0 (never), and the recorded values are unchanged. At 4 doublings (about 11 months at the fast pace) C beats Rust for a 50-KLOC mixed Java service from a $1M bill if ported in 2028, and at almost any bill by 2030 (rust-or-c page, `closec` slider).

## New projects

`projectCosts` compares four strategies for a service not yet built, each as expected discounted lifetime cost (lower is better):

| Strategy | Code | Build | Servers |
|---|---|---|---|
| Usual language | `L` | `KLOC · unitCost(src)` | full bill |
| Rust from day one | `T_now` | `KLOC · unitCost(rust)`, averaged over the first year's ramp | bill × (1 − share at realizability 0.9) |
| Hot code in Rust | `hybrid` | 20% in Rust, 80% in the usual language | partial share, plus bilingual cost |
| Usual, port later | `L_port_later` | as `L` | as `L`, then at year 3 the best port given the bill that turned out |

The project's eventual bill is uncertain: lognormal around `spend_median` with `spend_sigma`, it ramps up over `ramp_years`, and the project is shut at year 2 with probability `p_kill`. `L_port_later` judges the port with hindsight on the bill that turned out, so it is the strongest case for waiting.

The expectation is computed exactly, not sampled. Every strategy but `L_port_later` is linear in the bill, so its expected cost is its cost at the mean bill, `spend_median · e^(σ²/2)`. `L_port_later` takes, for each bill, the best of not porting and porting each share in `X_GRID`: the upper envelope of straight lines. `expectedBest` integrates that envelope against the lognormal segment by segment. `test/check.ts` checks it against 400,000 random bills.

`rustNowAdvantage` = (cheapest other strategy − `T_now`) ÷ `L`. The start year for Rust is the first year that is positive.

The pages use `M.project` (`projectSplit`), which keeps only `L` and `T_now` at the mean bill and splits each into people and servers.

## How sure: the 200 draws

`report.ts` uses `drawParams(200, 1)` from `uncertainty.ts`, which redraws every input with a range from a triangular distribution over (low, base, high), with a seeded generator so the report is the same on every run. It reruns `projectCosts` on each draw per project and year. Most ranges are skewed against Rust (for example `rust.lang_defect` 0.3 to 1.0 around 0.6, `resid_port` 0.03 to 0.20 around 0.08), so the average draw is less favourable than the base case. Output: the share of draws in which Rust from day one is cheapest, and for the example services the chance the best port pays. `tornado` gives a one-at-a-time sensitivity table for the internal service started in 2028.

## Contracts

These hold today and the code relies on them. A change that breaks one breaks something elsewhere.

1. **Port value is linear in the bill.** `portLine` and `breakeven` fit a line from two evaluations; new-project costs use the mean bill, and `expectedBest` assumes straight lines. Any term added to `portValue` or `projectCosts` must be proportional to the bill or independent of it. A threshold, a cap or a bill-dependent probability would silently break the bar and the expectation.
2. **One model, everywhere.** The report, the tests and the pages run the same modules: `explorer/build.ts` bundles `model/*.ts` into each page. After any change run `node test/check.ts`: 32,920 values, most of them recorded from the Python model and the old browser copy it replaced. A deliberate change to the numbers means re-recording the reference, and saying so.
3. **One source for every number.** The build writes `params()` into each page; the pages read only `P`. Don't put a constant in a page.
4. **The bundler's rules.** `build.ts` handles imports one per line from `./name.ts`, `import type` lines, `export function|const` and `export {..} from`. It stops with an error on anything else, so a new module must keep to these.
5. **Saving share does not change with time.** It reads only `cpu`, `mem`, the hot-spot exponents and realizability, none of which `atYear` moves. The language tax is therefore a fixed number for a given service; only the bar moves.

## What is assumed

Every input carries a `status` in `inputs.ts`. Nearly all are `placeholder` (a reasoned guess with a named source type) or `recalled`; none is `verified`. The inputs the results are most sensitive to, and the weakest:

- `resid_port` and `overrun_agent`: people's hours left per agent-ported KLOC. No published measurement of agent-era ports exists; translation alone is 1–5% of build hours but only 62–92% equivalent, and closing the gap is unmeasured.
- `lang_slice` and `lang_defect`: drawn from benchmark resolve rates and type-checker studies, not review hours.
- The pace anchor (a 25-minute 99% horizon in January 2026, carried forward at 2.8 months a doubling) and the 35-minute median task.
- `review_end` (mid-2028): the author's estimate.
- `port_floor_h` and `oracle_h_kloc`: the human work around a port. Both are guesses; the floor matters most for small services and short remaining lives.

The model is a cost model of one service at a time. It does not model hiring, the supply of Rust engineers beyond the salary premium, library gaps, or the cost of freezing features while a port runs (at agent-era durations of weeks to a few months, that is small next to the floor).

## Findings from writing this

- **Halving switch.** In the Python, a halving time of 0 in `TRENDS` did not freeze a cost; `at_year` fell back to the pace's halving time. The TypeScript drops those `TRENDS` entries: the halvings come only from `pace`, and `pace(months, false)` freezes them.
- **The review penalty does not follow the pace.** It fades by a fixed date. In the slowdown case people are still reviewing in 2030, but the model has already dropped the extra cost of an unfamiliar language. This favours Rust slightly in the slow case.
- **New-project results moved slightly with the move to TypeScript.** The Python sampled the bill (2,000 to 4,000 draws, 600 inside each uncertainty draw), and its means were off by 1–6%. Two first-year entries in the report moved: the data pipeline (fast pace, experienced team) from 2023 to ≤2022, and the infrastructure component (slow pace, new team) from 2023 to ≤2022. With a million samples the Python agrees with the exact figure. The random draws also differ (a different generator), so the "how sure" shares and percentiles move by a few points. `test/results-python.md` keeps the Python's report for comparison.
- **`check.ts` does not cover** the people/servers split in `M.project` (it checks the totals) or the report's tables, which are only compared by eye with `test/results-python.md`.

## Where to look

| To change | Edit |
|---|---|
| An input value or range | `model/inputs.ts`, then `node explorer/build.ts` |
| A formula | the module in `model/`, then `node test/check.ts` |
| The pace | `model/pace.ts` (the pages get it from the bundle) |
| The report | `model/report.ts`; `node model/report.ts` writes `model/output/results.md` |
| What a page shows | `pages/<slug>.js` or `explorer/template.html`, then `node explorer/build.ts` |
| The article's stills | `explorer/stills.py` (Python, Chrome and Pillow) |
| The Python this replaced | `models/_archive/rust-porting-python/` (not published) |
