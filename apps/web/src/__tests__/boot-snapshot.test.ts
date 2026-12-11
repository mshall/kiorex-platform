import { afterEach, describe, expect, it } from "vitest";
import { INFO_PAGES } from "@/info/pages";
import { BUTTONS, bootScript, fontScript, snapshotWords, withSnapshot } from "../../scripts/boot-snapshot.mjs";

const words = snapshotWords();
const run = (path: string) => {
  window.history.replaceState({}, "", path);
  document.body.innerHTML = '<div id="root"></div>';
  new Function(bootScript(words).replace(/^<script>|<\/script>$/g, ""))(); // jsdom has no document.fonts, so it shows at once
  return document.getElementById("kx-prerender");
};
afterEach(() => { sessionStorage.clear(); document.body.innerHTML = ""; document.documentElement.className = ""; });

describe("static first screen of the public pages", () => {
  it("puts the page's own headline and sentence on screen for home and an information page, in the URL's language", () => {
    expect(run("/en")!.querySelector("h1")!.textContent).toBe(words.en![""]![0]);
    const p = run("/ar/pharmacy")!;
    expect(p.querySelector("h1")!.textContent).toBe(words.ar!.pharmacy![0]);
    expect(p.querySelectorAll("li")).toHaveLength(3);
    expect(p.nextElementSibling!.id).toBe("root");
  });
  it("asks for the language's own fonts from <head>, and for none on an app screen", () => {
    const ask = (path: string) => {
      window.history.replaceState({}, "", path);
      document.head.innerHTML = "";
      new Function(fontScript(words).replace(/^<script>|<\/script>$/g, ""))();
      return [...document.head.querySelectorAll('link[rel="preload"]')].map((l) => l.getAttribute("href"));
    };
    expect(ask("/ar/pharmacy")).toContain("/fonts/ibm-plex-sans-arabic-400.woff2");
    expect(ask("/en")).toEqual(["/fonts/plus-jakarta-sans-700.woff2", "/fonts/plus-jakarta-sans-400.woff2"]);
    expect(ask("/en/appointments")).toEqual([]);
  });
  it("reserves as many buttons as a signed-out visitor gets (flags off)", () => {
    for (const d of INFO_PAGES) {
      const open = !d.soon && !!d.to && !d.flag;
      const n = 1 + (open ? 1 : 0) + (d.slug === "contact" ? 2 : 0) /* help case and providers */ + (d.slug === "help" ? 1 : 0);
      expect(BUTTONS[d.slug] ?? 1, d.slug).toBe(Math.min(n, 4));
    }
  });
  it("stays out of the way on app screens and for a signed-in visitor", () => {
    expect(run("/en/appointments")).toBeNull();
    expect(run("/en/signin")).toBeNull();
    expect(run("/en/constructor")).toBeNull();
    sessionStorage.setItem("oidc.user:x:y", "{}");
    expect(run("/en/pharmacy")).toBeNull();
  });
  it("is added once to the built document with its hash in the policy", () => {
    const out = withSnapshot('<html><head><meta charset="UTF-8" /></head><body><div id="root"></div></body></html>', words);
    expect(out).toMatch(/script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/);
    expect(out.match(/kx-prerender"/g)?.length).toBeGreaterThan(0);
  });
});
