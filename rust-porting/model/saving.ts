// How much of a server bill a language costs: the share a port removes, and the cost of keeping two
// languages. Neither changes with time.
import type { Globals, LangName, LangValues, Workload } from './inputs.ts';

// Share of the server bill removed by moving share x of the code from src to tgt (Amdahl on cost).
// CPU is concentrated in hot spots (x^hotspot_a captures most of it); memory less so (x^hotspot_a_mem).
// `realizability` is the share of the theoretical saving released as cash.
export function savingShare(src: LangName, tgt: LangName, w: Workload, x: number, realizability: number,
                            g: Globals, L: Record<LangName, LangValues>): number {
  if (x <= 0) return 0;
  const fCpu = w.f * x ** g.hotspot_a;
  const fMem = (w.fmem ?? w.f) * x ** g.hotspot_a_mem;
  const rCpu = (1 - fCpu) + fCpu * L[tgt].cpu / L[src].cpu;
  const rMem = (1 - fMem) + fMem * L[tgt].mem / L[src].mem;
  return w.compute * ((1 - w.mem_bound) * (1 - rCpu) + w.mem_bound * (1 - rMem)) * realizability;
}

// Share of source maintenance added by keeping two languages: 0 at x = 0 or x = 1.
export function bilingualTax(x: number, g: Globals): number {
  return x > 0 && x < 1 ? g.bilingual * Math.sqrt(x) : 0;
}
