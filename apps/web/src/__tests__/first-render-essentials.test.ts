import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** Depth Master 05/T15: essential controls are visible and operable on the first frame, and stay so when an animation fails or motion is reduced. */
const css = readFileSync("src/styles/index.css", "utf8");
const landing = readFileSync("src/pages/LandingPage.tsx", "utf8");

describe("first render of the home hero", () => {
  it("the heading block, the care search and the join links use the soft entrance, which never starts transparent", () => {
    expect(css).toMatch(/@keyframes kx-rise-soft \{ from \{ transform: translateY\(8px\); \} to \{ transform: none; \} \}/);
    expect(css).not.toMatch(/@keyframes kx-rise-soft[^}]*opacity/);
    expect(landing).toMatch(/className="kx-rise-soft"[^>]*>\s*<HeroSearch \/>/);
    expect(landing).toMatch(/kx-rise-soft space-y-3 sm:space-y-5/);
    expect(landing).not.toMatch(/className="kx-rise"[^>]*>\s*<HeroSearch/);
  });
  it("reduced motion removes every entrance animation and the scroll reveal never hides content", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.kx-rise, \.kx-rise-soft/);
    const reveal = /^\.kx-reveal \{[^}]*\}/m.exec(css)![0]; expect(reveal).not.toMatch(/opacity/); // scroll reveal only moves content; it never hides it
  });
  it("the search sits in the first column in every variant: the variant only replaces the visual", () => {
    const gridStart = landing.indexOf("lg:grid-cols-[1.15fr_0.85fr]");
    expect(landing.indexOf("<HeroSearch />", gridStart)).toBeGreaterThan(gridStart);
    expect(landing.indexOf("<HeroSearch />", gridStart)).toBeLessThan(landing.indexOf("<HeroVisual live={live} />", gridStart));
  });
});
