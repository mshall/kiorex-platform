import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { deploymentLabel } from "@/lib/deployment-mode";
import { DeploymentModeBanner } from "./DeploymentModeBanner";

describe("deployment mode label", () => {
  it("shows an Arabic or English label for demo and test, nothing for live, prelaunch or unset, and the test label for an unknown value", () => {
    expect(deploymentLabel("INVESTOR_DEMO", "ar")).toMatch(/تجريبية/);
    expect(deploymentLabel("investor-demo", "en")).toMatch(/synthetic/i);
    expect(deploymentLabel("INTERNAL_TEST", "en")).toMatch(/Test environment/);
    expect(deploymentLabel("typo", "en")).toMatch(/Test environment/);
    expect(deploymentLabel("LIVE", "en")).toBeNull();
    expect(deploymentLabel("PUBLIC_PRELAUNCH", "ar")).toBeNull();
    expect(deploymentLabel(undefined, "en")).toBeNull();
  });
  it("the banner has no close control and renders nothing when unset", () => {
    const on = renderToStaticMarkup(createElement(DeploymentModeBanner, { mode: "INVESTOR_DEMO" }));
    expect(on).toContain('data-testid="deployment-mode-banner"');
    expect(on).not.toContain("<button");
    expect(renderToStaticMarkup(createElement(DeploymentModeBanner, { mode: "" }))).toBe("");
  });
});
