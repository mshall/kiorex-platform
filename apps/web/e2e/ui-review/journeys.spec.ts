import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { signInAs } from "./session";

/**
 * The booking journey on the private stack, step by step: search -> provider profile -> pick a time -> checkout (hold, consents, deposit,
 * what is due now). Screenshots per step (EN and AR, desktop and phone) and the axe gate on the profile and checkout steps.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const LABEL = process.env.UI_LABEL ?? "before";
const AXE = path.resolve(here, "../../../../node_modules/axe-core/axe.min.js");
const VIEWPORTS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } } as const;

async function serious(page: Page) {
  await page.addScriptTag({ path: AXE });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const v = await page.evaluate(async () => (await (window as any).axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } })).violations.map((x: any) => ({ id: x.id, impact: x.impact, t: x.nodes.slice(0, 2).map((n: any) => n.target.join(" ")) })));
  return (v as { id: string; impact: string; t: string[] }[]).filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} ${x.t.join(" | ")}`);
}

for (const lang of ["en", "ar"] as const) for (const [vp, size] of Object.entries(VIEWPORTS)) {
  test(`booking journey ${LABEL} ${lang} ${vp}`, async ({ page }) => {
    const dir = path.join(here, "out", LABEL, `journey-${lang}-${vp}`); mkdirSync(dir, { recursive: true });
    const shot = (n: string) => page.screenshot({ path: path.join(dir, `${n}.png`), fullPage: true });
    await page.setViewportSize(size);
    await page.addInitScript(([l]) => { try { localStorage.setItem("kx-lang", l); } catch { /* storage unavailable */ } }, [lang]);
    await signInAs(page, `ui_patient_${lang}_${vp}`);
    await page.goto("/search"); await page.locator('a[href*="/doctors/lst_doc"]').first().waitFor(); await shot("1-search");
    await page.goto(`/${lang}/doctors/lst_doc`).catch(() => undefined);
    if (!(await page.getByTestId("doctor-name").isVisible().catch(() => false))) await page.goto("/doctors/lst_doc");
    await page.getByTestId("doctor-name").waitFor(); await page.waitForTimeout(500); await shot("2-profile");
    const bad: string[] = (await serious(page)).map((x) => `profile ${x}`);
    if (vp === "phone" && await page.getByTestId("open-booking").isVisible().catch(() => false)) { await page.getByTestId("open-booking").click(); await page.waitForTimeout(400); await shot("3-booking-sheet"); }
    await page.getByTestId("slot-button").first().click(); await shot("4-time-picked");
    await page.getByTestId("continue-booking").click();
    await page.getByTestId("confirm-booking").waitFor({ timeout: 20_000 }); await page.waitForTimeout(500); await shot("5-checkout");
    bad.push(...(await serious(page)).map((x) => `checkout ${x}`));
    if (LABEL !== "before") expect(bad, bad.join("\n")).toEqual([]);
    else if (bad.length) console.warn(bad.join("\n"));
  });
}
