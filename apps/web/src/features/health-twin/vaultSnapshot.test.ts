import { describe, expect, it } from "vitest";
import type { VaultItem } from "@/api/services";
import { vaultSnapshot } from "./vaultSnapshot";

const item = (id: string, dependantId: string | null, extra: Partial<VaultItem> = {}): VaultItem => ({
  id, kind: "PRESCRIPTION", title: "Synthetic", source: "CLINIC", clinicId: null, dependantId, signedAt: null,
  hasFile: false, fileName: null, mimeType: null, sizeBytes: null, createdAt: "2026-02-01T00:00:00Z", ...extra,
});
const base = { person: { id: "me", name: "Synthetic Patient" }, dependantId: undefined, locale: "en" as const, now: "2026-03-01T00:00:00Z" };

describe("vaultSnapshot", () => {
  it("never mixes family members and paints nothing", () => {
    const items = [item("a", null), item("b", "child-1")];
    expect(vaultSnapshot({ ...base, items }).timeline.map((e) => e.recordId)).toEqual(["a"]);
    const child = vaultSnapshot({ ...base, person: { id: "child-1", name: "Child" }, dependantId: "child-1", items });
    expect(child.timeline.map((e) => e.recordId)).toEqual(["b"]);
    expect(child.timeline[0].patientId).toBe("child-1");
    expect(child.links).toEqual([]);
  });
  it("marks a cancelled prescription and a failed source", () => {
    expect(vaultSnapshot({ ...base, items: [item("a", null, { rxState: "CANCELLED" })] }).timeline[0].title).toContain("cancelled");
    expect(vaultSnapshot({ ...base, items: undefined }).capabilities.timeline).toBe("error");
    expect(vaultSnapshot({ ...base, items: [] }).capabilities.timeline).toBe("empty");
  });
});
