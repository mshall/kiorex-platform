import { describe, expect, it } from "vitest";
import { HOME_EXPERIMENTS, HOME_EXPERIMENT_SURFACE, homeVariantOf, specProblems } from "./home-experiments";

const as = (variant: string, surface = HOME_EXPERIMENT_SURFACE) => [{ experiment: "e1", surface, variant, flagKey: null }];
describe("home experiments A/B/C", () => {
  it("every variant is fully defined: hypothesis, eligibility, guardrails with speed, sample plan, stopping rule, rollback, search above the fold", () => {
    for (const s of Object.values(HOME_EXPERIMENTS)) expect(specProblems(s), s.variant).toEqual([]);
  });
  it("B is labelled as an example, C is not a fixture", () => { expect(HOME_EXPERIMENTS.B.fixtureLabelled).toBe(true); expect(HOME_EXPERIMENTS.C.fixtureLabelled).toBe(false); });
  it("no assignment, control, an unknown key or another surface is A", () => {
    expect(homeVariantOf([])).toBe("A"); expect(homeVariantOf(as("control"))).toBe("A"); expect(homeVariantOf(as("zzz"))).toBe("A"); expect(homeVariantOf(as("b", "landing.home.hero_copy"))).toBe("A");
  });
  it("b and c map to B and C", () => { expect(homeVariantOf(as("b"))).toBe("B"); expect(homeVariantOf(as("c"))).toBe("C"); });
  it("a definition without a guardrail or with a loose margin is rejected", () => {
    expect(specProblems({ ...HOME_EXPERIMENTS.A, guardrails: [] }).length).toBeGreaterThan(0);
    expect(specProblems({ ...HOME_EXPERIMENTS.A, guardrails: [{ metric: "page_slow", marginAbs: 0.5 }] })).toContain("guardrail margin out of range");
  });
});
