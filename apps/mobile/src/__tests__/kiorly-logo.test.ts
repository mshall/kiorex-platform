import { buildLogo } from "@/brand/kiorly-logo/model";

describe("Kiorly Unified Brand Identity V1.0 (patient app)", () => {
  it("core logo: indigo bars, light and dark ground tones", () => {
    expect(buildLogo({ product: "core", theme: "light" }).colors.primary).toBe("#3730A3");
    expect(buildLogo({ product: "core", theme: "dark" }).colors.primary).toBe("#6366F1");
    expect(buildLogo({ product: "core", theme: "light" }).colors.coral).toBe("#E8735E");
  });
});
