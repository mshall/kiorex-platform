import { readFileSync } from "node:fs";
import path from "node:path";

// The CDN (cdn-edge spa_rewrite) and `vite preview` must serve the prerendered first screens for exactly the same paths (3 Dec 2026, phone LCP).
const root = path.resolve(__dirname, "../../../..");
const routes: Record<string, string> = JSON.parse(readFileSync(path.join(root, "apps/web/scripts/prerender-routes.json"), "utf8"));
const tf = readFileSync(path.join(root, "infra/tofu/modules/aws/cdn-edge/main.tf"), "utf8");

describe("prerendered routes", () => {
  it("the CDN function maps every route in prerender-routes.json to its file, and nothing else", () => {
    const block = /var prerendered = \{([^}]*)\}/.exec(tf)?.[1] ?? "";
    const cdn = Object.fromEntries([...block.matchAll(/"([^"]+)":\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
    expect(cdn).toEqual(Object.fromEntries(Object.entries(routes).map(([k, v]) => [k, `/${v}`])));
  });
  it("language homes use share shells; sign-in and welcome stay Playwright-prerendered (signed-out, no personal data)", () => {
    expect(routes["/ar"]).toBe("prerender/ar/home.html");
    expect(routes["/en"]).toBe("prerender/en/home.html");
    for (const [route, file] of Object.entries(routes)) {
      if (route === "/ar" || route === "/en") continue;
      expect(route).toMatch(/^\/(en|ar)\/(signin|welcome)$/);
      expect(file).toBe(`prerender${route}.html`);
    }
  });
});
