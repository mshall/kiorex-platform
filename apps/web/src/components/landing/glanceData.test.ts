import { describe, expect, it } from "vitest";
import { glanceOptions } from "./glanceData";

describe("glanceOptions", () => {
  it.each(["en", "ar"])("is one labelled side of example data (%s)", (lang) => {
    const o = glanceOptions(lang) as { single: boolean; note: string; label: string; data: Record<string, Record<string, unknown>> };
    expect(o.single).toBe(true);
    expect(o.note.length).toBeGreaterThan(10);
    expect(o.label.length).toBeGreaterThan(3);
    for (const k of ["greeting", "kpi", "gauge", "rings", "range", "alert", "feed", "insight"]) {
      expect(o.data[k]!.life, k).toBeTruthy();
      expect(o.data[k]!.work, k).toBeUndefined();
    }
  });
  it("switches the accent and scheme for dark", () => {
    expect(glanceOptions("en", true)).toMatchObject({ scheme: "dark", accent: { life: "#6366F1" } });
    expect(glanceOptions("en")).toMatchObject({ scheme: "light", accent: { life: "#3730A3" } });
  });
});
