// People's work on a port that the agent share does not take over.
//   floor: hours per port paced by people and organizations (approvals, security review, ops
//     readiness, cutover); flat per port, never falls.
//   oracle: hours to build the tests and differential harness the `oracle` input assumes, for the
//     share of the service with no usable tests (test_gap); scales with KLOC ported and falls with
//     the halve_defects clock (year.ts), since agents write the tests and people decide what is correct.
// Triage of what the tests report stays in resid_port; this pays only for building them.
import type { YearGlobals } from './year.ts';

export function humanPortHours(g: YearGlobals, kloc: number, x: number, testGap = g.test_gap): { floor: number; oracle: number } {
  if (x <= 0) return { floor: 0, oracle: 0 };
  return { floor: g.port_floor_h, oracle: x * kloc * testGap * g.oracle_h_kloc };
}
