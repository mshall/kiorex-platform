import { canAutoReload } from "@/i18n/restart";

it("never reloads twice within a minute", () => {
  expect(canAutoReload(null)).toBe(true);
  expect(canAutoReload(1_000, 30_000)).toBe(false);
  expect(canAutoReload(1_000, 62_000)).toBe(true);
});
