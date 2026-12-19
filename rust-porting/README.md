# Rust porting model

A cost model of when server software should be written in, or ported to, Rust (or C) once AI agents write most of the code.

**[Open the explorer](https://cbrady321.github.io/1001-models/rust-porting/)**: set your service's language, workload, size and yearly bill, and the pace of AI progress. The chart shows, year by year, whether to leave the service alone, port its busiest code, or port all of it.

It accompanies the article *Rust is the New Python* on [Thousand and One](https://thousandandone.substack.com).

## One page per graphic

Each graphic in the article is a still of one of these pages, at its default settings.

| Page | What it shows |
|---|---|
| [why-the-sums-flip](https://cbrady321.github.io/1001-models/rust-porting/why-the-sums-flip/) | What a new project costs over its life, people and servers, by the year it starts |
| [language-share](https://cbrady321.github.io/1001-models/rust-porting/language-share/) | How much of every $100 of servers goes on the language |
| [language-tax](https://cbrady321.github.io/1001-models/rust-porting/language-tax/) | One service's language tax per 1,000 lines, against the falling bar for a port |
| [rust-or-c](https://cbrady321.github.io/1001-models/rust-porting/rust-or-c/) | What a port to Rust is worth, and what a port to C is worth |

## Why the answer changes over time

A service costs money to write, to check and to run. Python, Java, Node and Go won because people write them quickly, and people were the expensive part. As agents take over the writing, what is left is checking the code and running it. Rust's strict compiler makes checking cheaper and its programs need fewer servers. The model works out when that tips the total cost, for new projects and for porting existing services.

## What's here

| Path | What it is |
|---|---|
| `index.html` | The explorer, built and self-contained. GitHub Pages serves it. |
| `model/` | The model in TypeScript, one module per mechanism: `inputs.ts` (every input, with its base value, range, unit and source), `pace.ts`, `year.ts`, `cost.ts`, `saving.ts`, `port.ts`, `human.ts`, `timing.ts`, `project.ts`, `uncertainty.ts`, and `facade.ts`, which is what the pages call |
| `model/report.ts` | Runs every scenario and writes the tables to `model/output/results.md` |
| `MODEL.md` | How the model works: the formulas, the contracts the code relies on, what is assumed |
| `pages/` | The source of the four graphic pages: one `.js` each, plus the shared `shell.html` |
| `explorer/` | The explorer's page (`template.html`) and `build.ts`, which bundles the model into the explorer and the graphic pages |
| `test/check.ts` | Checks the model against 32,915 values recorded from the earlier Python and browser versions, plus the human-cost terms |
| `explorer/stills.py` | Takes the article's still images from the graphic pages |

## Running it

Needs Node 22.18 or later, which runs TypeScript directly. Nothing to install.

```bash
cd rust-porting
node test/check.ts            # the model against the recorded values
node model/report.ts          # tables in model/output/results.md
node explorer/build.ts        # rebuilds the explorer and the four graphic pages
python3 explorer/stills.py ~/Desktop/stills   # needs Chrome and Pillow
```

## Links with settings

The graphic pages keep their settings in the address, so a link can open one on a particular service: `language-tax/#lang=java&work=memory_bound&kloc=80&bill=400000`. Change a control and copy the address to share what you see.

## Links into the explorer

A link can open the explorer set to one service: `#java-busy-services`, `#python-heavy-compute`, and so on. The first part is the language (`python`, `node`, `java`, `go`, `csharp`). The second is the bill zone (`back-office`, `business-apps`, `busy-services`, `heavy-compute`, `hyperscale`). Add `-slow` for AI progress that slows to a doubling a year, for example `#java-busy-services-slow`.

## Limits

The checking costs come from benchmarks and defect studies, not measured review hours on agent-era ports. Treat the results as dates and shapes to test, not forecasts. A real port measured against the model is the next step.
