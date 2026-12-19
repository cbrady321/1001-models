// How sure are we? Random draws over every input's range, and one-at-a-time swings (tornado).
import { params } from './inputs.ts';
import type { Input, Params } from './inputs.ts';

// Small seeded generator (mulberry32): the same seed gives the same draws in Node and in a browser.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One draw from the triangular distribution low..base..high (the base when the range is empty).
export function triangular(i: Input, u: number): number {
  const { low: a, base: c, high: b } = i;
  if (a === b) return c;
  const fc = (c - a) / (b - a);
  return u < fc ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

// n sets of values, every input drawn from its triangular range.
export function drawParams(n: number, seed = 1): Params[] {
  const r = rng(seed);
  return Array.from({ length: n }, () => params(i => triangular(i, r())));
}

// Share of draws for which `wins` holds.
export function howSure(draws: Params[], wins: (P: Params) => boolean): number {
  return draws.filter(wins).length / draws.length;
}

// One row per input: its range and the result with only that input at its low and at its high end.
export type TornadoRow = { name: string; low: number; high: number; atLow: number; atHigh: number };

// Inputs are named as params() names them ('eng_rate', 'rust.prem', 'review_end'). `include` picks
// which inputs swing; rows come back widest swing first.
export function tornado(fn: (P: Params) => number, include: (name: string) => boolean): { base: number; rows: TornadoRow[] } {
  const base = fn(params());
  const names: [string, Input][] = [];
  params((i, name) => { if (i.low !== i.high && include(name)) names.push([name, i]); return i.base; });
  const rows = names.map(([name, inp]) => {
    const at = (v: number) => fn(params((i, n) => (n === name ? v : i.base)));
    return { name, low: inp.low, high: inp.high, atLow: at(inp.low), atHigh: at(inp.high) };
  });
  rows.sort((p, q) => Math.abs(q.atLow - q.atHigh) - Math.abs(p.atLow - p.atHigh));
  return { base, rows };
}
