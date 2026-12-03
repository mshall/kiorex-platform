import { createHash } from "node:crypto";
import { cspFor, cspProblems, withCsp } from "../../scripts/csp.mjs";

// Kiorly Pay threat 5: the document policy that guards checkout and payment pages (scripts/csp.mjs).
const DOC = `<!doctype html><html><head><meta charset="UTF-8" /><title>x</title><script>var l = "ar";</script></head><body><div id="root"></div><script type="module" crossorigin src="/assets/index-abc.js"></script></body></html>`;
const sha = (s: string) => `'sha256-${createHash("sha256").update(s, "utf8").digest("base64")}'`;

describe("checkout script integrity policy", () => {
  it("allows this origin and the exact hash of each inline script only; bans inline handlers, plugins and base tag hijack", () => {
    const p = cspFor(DOC, {});
    expect(p).toContain(`script-src 'self' ${sha('var l = "ar";')};`);
    expect(p).toMatch(/script-src-attr 'none'/); expect(p).toMatch(/object-src 'none'/); expect(p).toMatch(/base-uri 'self'/);
    expect(/script-src ([^;]*)/.exec(p)![1]).not.toMatch(/unsafe|\*|https:|data:|blob:/);
    expect(p).toMatch(/form-action 'self' https:/); // a provider's POST redirect page
  });
  it("lists the build's own origins (Passport, map) for connections and the map's RTL plugin by its exact https URL only", () => {
    const p = cspFor(DOC, { VITE_OIDC_AUTHORITY: "https://passport.example.test/oidc", VITE_MAP_STYLE_URL: "https://maps.example.test/style.json", VITE_MAP_RTL_TEXT_PLUGIN_URL: "https://cdn.example.test/rtl/1.0/rtl.js?x=1" });
    expect(p).toContain("connect-src 'self' https://passport.example.test https://maps.example.test https: wss:");
    expect(p).toContain("https://cdn.example.test/rtl/1.0/rtl.js;"); // exact file, no query, never the whole CDN
    expect(cspFor(DOC, { VITE_MAP_RTL_TEXT_PLUGIN_URL: "http://cdn.example.test/rtl.js" })).not.toContain("cdn.example.test"); // http never
  });
  it("withCsp puts the policy before any script, replaces an older one, and a built document then has no problem", () => {
    const once = withCsp(DOC); const twice = withCsp(once.replace('var l = "ar";', 'var l = "en";'));
    expect(once.indexOf('http-equiv="Content-Security-Policy"')).toBeLessThan(once.indexOf("<script"));
    expect(twice.match(/Content-Security-Policy/g)).toHaveLength(1);
    expect(twice).toContain(sha('var l = "en";').replace(/'/g, ""));
    expect(cspProblems(once)).toEqual([]);
  });
  it("the build check refuses: no policy, an inline script added after hashing, an inline handler, a third-party script without SRI or outside script-src", () => {
    expect(cspProblems(DOC)).toEqual(["no Content-Security-Policy meta"]);
    const built = withCsp(DOC);
    expect(cspProblems(built.replace("</body>", "<script>steal()</script></body>")).join()).toMatch(/is not allowed by the policy/);
    expect(cspProblems(built.replace('<div id="root">', '<div id="root" onclick="x()">')).join()).toMatch(/inline event handler/);
    const ext = built.replace("</body>", '<script src="https://js.example-psp.test/v3/checkout.js"></script></body>');
    expect(cspProblems(ext)).toEqual(expect.arrayContaining(["third-party script without Subresource Integrity: https://js.example-psp.test/v3/checkout.js", "third-party script origin not in script-src: https://js.example-psp.test/v3/checkout.js"]));
  });
});
