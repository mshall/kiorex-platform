import { describe, expect, it } from "vitest";
import { composePageTitle } from "@/hooks/usePageTitle";

describe("composePageTitle", () => {
  it("joins the screen heading and the product", () => expect(composePageTitle("Kiorly Lab", "Worklist")).toBe("Worklist - Kiorly Lab"));
  it("falls back to the product", () => { expect(composePageTitle("Kiorly Ops", "")).toBe("Kiorly Ops"); expect(composePageTitle("Kiorly Ops", null)).toBe("Kiorly Ops"); });
  it("does not repeat the product and collapses whitespace", () => { expect(composePageTitle("Kiorly Ops", "Kiorly Ops")).toBe("Kiorly Ops"); expect(composePageTitle("X", "  Open \n orders ")).toBe("Open orders - X"); });
});
