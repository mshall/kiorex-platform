import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { signInAs, stack, token } from "./session";

/**
 * Imaging, dental and nurse home-visit journeys on the patient web (3 Dec 2026), on the PRIVATE stack (private-stack.mjs + seed.mjs with UI_PG):
 * the API's MOCK imaging centre (verified by two ops users in the seed) and MOCK dental clinic, the fake Clinic's synthetic nurse listing.
 * EN and AR, desktop and phone; screenshots per step; axe (WCAG 2.0/2.1/2.2 A/AA) must report no serious or critical violation on any step.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const AXE = path.resolve(here, "../../../../node_modules/axe-core/axe.min.js");
const VIEWPORTS = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } } as const;

async function serious(page: Page, step: string) {
  await page.mouse.move(1, 1); await page.waitForTimeout(300); // no pointer left hovering a control mid colour transition
  // let entrance animations end (the consent banner slides and fades in after the page): axe would measure half-transparent colours
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  await page.addScriptTag({ path: AXE });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const v = await page.evaluate(async () => (await (window as any).axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } })).violations.map((x: any) => ({ id: x.id, impact: x.impact, t: x.nodes.slice(0, 2).map((n: any) => n.target.join(" ")) })));
  return (v as { id: string; impact: string; t: string[] }[]).filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${step}: ${x.id} ${x.t.join(" | ")}`);
}
async function setup(page: Page, lang: string, vp: keyof typeof VIEWPORTS, name: string, sub: string) {
  const dir = path.join(here, "out", "verticals", `${name}-${lang}-${vp}`); mkdirSync(dir, { recursive: true });
  await page.setViewportSize(VIEWPORTS[vp]);
  await page.addInitScript(([l]) => { try { localStorage.setItem("kx-lang", l); } catch { /* storage unavailable */ } }, [lang]);
  await signInAs(page, sub);
  const errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message));
  return { shot: (n: string) => page.screenshot({ path: path.join(dir, `${n}.png`), fullPage: true }), errors };
}
const noOverflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

for (const lang of ["en", "ar"] as const) for (const vp of ["desktop", "phone"] as const) {
  test(`imaging: referral -> centre -> scan -> time -> booked -> cancel (${lang} ${vp})`, async ({ page }) => {
    const { shot, errors } = await setup(page, lang, vp, "imaging", `ui_img_${lang}_${vp}`);
    const bad: string[] = [];
    await page.goto(`/${lang}/imaging`);
    await expect(page.getByTestId("imaging-referral").first()).toBeVisible();
    await expect(page.getByTestId("imaging-referral-only")).toBeVisible();
    await shot("1-referrals"); bad.push(...await serious(page, "referrals"));
    await page.getByTestId("imaging-referral").filter({ has: page.getByTestId("imaging-book") }).first().getByTestId("imaging-book").click();
    await expect(page.getByTestId("imaging-book-page")).toBeVisible();
    await page.getByTestId("imaging-centre").first().click();
    await page.getByTestId("imaging-service").first().click();
    await page.getByTestId("slot-calendar").getByTestId("slot-button").first().click();
    await expect(page.getByTestId("imaging-confirm")).toBeEnabled();
    await shot("2-time-picked"); bad.push(...await serious(page, "book"));
    expect(await noOverflow(page), "no horizontal overflow on the booking screen").toBe(true);
    await page.getByTestId("imaging-confirm").click();
    await expect(page).toHaveURL(/\/imaging\?booked=1/);
    await expect(page.getByTestId("imaging-booked")).toBeVisible();
    const booking = page.getByTestId("imaging-booking").filter({ has: page.getByTestId("imaging-cancel") }).first();
    await expect(booking).toBeVisible();
    await shot("3-booked"); bad.push(...await serious(page, "booked"));
    await booking.getByTestId("imaging-cancel").click();
    await expect(page.getByTestId("imaging-cancel-dialog")).toBeVisible();
    await shot("4-cancel-dialog"); bad.push(...await serious(page, "cancel dialog"));
    await page.getByTestId("imaging-cancel-confirm").click();
    await expect(page.getByTestId("imaging-cancel-dialog")).toBeHidden();
    await expect(page.locator('[data-testid="imaging-booking"][data-status="CANCELLED"]').first()).toBeVisible();
    await expect(page.locator('[data-testid="imaging-referral"][data-state="ISSUED"]')).toHaveCount(2); // the referral is bookable again
    expect(bad, bad.join("\n")).toEqual([]);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test(`dental: link with the clinic code -> plan -> ask for a visit -> unlink (${lang} ${vp})`, async ({ page }) => {
    const { shot, errors } = await setup(page, lang, vp, "dental", `ui_dental_${lang}_${vp}`);
    const bad: string[] = [];
    await page.goto(`/${lang}/dental`);
    await expect(page.getByTestId("dental-none")).toBeVisible();
    await shot("1-none"); bad.push(...await serious(page, "none"));
    await page.getByTestId("dental-link-open").click();
    await page.getByTestId("dental-orgref").fill("clinic-ui-1");
    await page.getByTestId("dental-code").fill("wrong-code");
    await page.getByTestId("dental-link-save").click();
    await expect(page.getByTestId("dental-link-error")).toBeVisible();
    await shot("2-link-error"); bad.push(...await serious(page, "link dialog"));
    await page.getByTestId("dental-code").fill("dental-ok");
    await expect(page.getByTestId("dental-code")).toHaveValue("DENTAL-OK");
    await page.getByTestId("dental-link-save").click();
    await expect(page.getByTestId("dental-clinic")).toBeVisible();
    await expect(page.getByTestId("dental-plan")).toBeVisible();
    await expect(page.getByTestId("dental-next-visit")).toBeVisible();
    await shot("3-plan"); bad.push(...await serious(page, "plan"));
    expect(await noOverflow(page), "no horizontal overflow on the plan").toBe(true);
    await page.getByTestId("dental-request").click();
    await expect(page.getByTestId("dental-request-result")).toBeVisible();
    await page.getByTestId("dental-unlink").click();
    await shot("4-unlink-dialog"); bad.push(...await serious(page, "unlink dialog"));
    await page.getByTestId("dental-unlink-confirm").click();
    await expect(page.getByTestId("dental-none")).toBeVisible();
    expect(bad, bad.join("\n")).toEqual([]);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test(`nurse home visit: search -> nurse -> home address -> time -> checkout (${lang} ${vp})`, async ({ page }) => {
    const sub = `ui_nurse_${lang}_${vp}`;
    const { shot, errors } = await setup(page, lang, vp, "nurse", sub);
    const s = stack(); const h = { authorization: `Bearer ${await token(sub)}`, "content-type": "application/json" };
    for (const purpose of ["MARKETPLACE_PROCESSING", "REMINDERS"]) await fetch(`${s.api}/api/v1/me/consents/${purpose}`, { method: "PUT", headers: h, body: JSON.stringify({ granted: true }) });
    const list = await (await fetch(`${s.api}/api/v1/me/addresses`, { headers: h })).json() as { id: string }[];
    if (!list.length) {
      const a = await (await fetch(`${s.api}/api/v1/me/addresses`, { method: "POST", headers: h, body: JSON.stringify({ label: "Home", governorate: "Cairo", district: "maadi", street: "Synthetic street 1", makeDefault: true }) })).json() as { id: string };
      expect((await fetch(`${s.api}/api/v1/me/addresses/${a.id}/confirm`, { method: "POST", headers: h })).status).toBe(200);
    }
    const bad: string[] = [];
    await page.goto(`/${lang}/search?careType=HOME_NURSING&serviceLocation=HOME&district=maadi`);
    await expect(page.locator('a[href*="/doctors/lst_nurse"]').first()).toBeVisible();
    await shot("1-search"); bad.push(...await serious(page, "search"));
    await page.goto(`/${lang}/doctors/lst_nurse?loc=home`);
    await page.getByTestId("doctor-name").waitFor();
    if (vp === "phone" && await page.getByTestId("open-booking").isVisible().catch(() => false)) await page.getByTestId("open-booking").click();
    await page.getByTestId("address-option").first().click();
    await expect(page.getByTestId("home-surcharge")).toBeVisible();
    await page.getByTestId("slot-calendar").getByTestId("slot-button").first().click();
    await shot("2-profile-home"); bad.push(...await serious(page, "profile"));
    await page.getByTestId("continue-booking").click();
    await expect(page.getByTestId("checkout-home")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("fee-surcharge")).toBeVisible();
    await expect(page.getByTestId("visit-district")).toContainText(/maadi|المعادي/i);
    await page.waitForTimeout(400);
    await shot("3-checkout"); bad.push(...await serious(page, "checkout"));
    expect(bad, bad.join("\n")).toEqual([]);
    expect(errors, errors.join("\n")).toEqual([]);
  });
}
