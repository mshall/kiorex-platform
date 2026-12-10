import { homeModel, layoutFor, setHidden, shift, type HomeSection } from "@/lib/homeLayout";

/** §44: order, hide, restore; versioned; unknown (retired) sections dropped; mandatory ones never hidden; sections that appear later are added. */
const S: HomeSection[] = [{ id: "a", mandatory: true }, { id: "b" }, { id: "c", capability: "lab" }];
const ids = (l: ReturnType<typeof layoutFor>, bp = "narrow" as const) => (l.orders?.[bp] ? [...l.orders[bp]!] : l.instances.map((x) => x.instanceId));

it("starts with the default order and shows only what the person may see", () => {
  expect(ids(layoutFor(homeModel(S, new Set()), null))).toEqual(["a", "b"]);
});
it("moves and hides, and never hides a mandatory section", () => {
  const m = homeModel(S, new Set(["lab"]));
  let l = layoutFor(m, null);
  l = setHidden(m, l, "b", true);
  l = shift(l, "c", -1);
  expect(ids(layoutFor(m, l))).toEqual(["a", "c", "b"]);
  expect(layoutFor(m, l).instances.find((x) => x.instanceId === "b")!.hidden).toBe(true);
  expect(setHidden(m, l, "a", true)).toBe(l);
  const forged = { ...l, instances: l.instances.map((x) => ({ ...x, hidden: true })) };
  expect(layoutFor(m, forged).instances.find((x) => x.instanceId === "a")!.hidden).toBe(false);
});
it("keeps working with a retired section, a section that appeared later and an unreadable copy", () => {
  const before = homeModel([...S.slice(0, 2), { id: "retired" }], new Set());
  const saved = shift(layoutFor(before, null), "retired", -1);
  const now = layoutFor(homeModel(S, new Set(["lab"])), saved);
  expect(ids(now)).toEqual(["a", "b", "c"]);
  expect(ids(layoutFor(homeModel(S, new Set()), { schemaVersion: 9 }))).toEqual(["a", "b"]);
});
