import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const html = readFileSync(path.resolve(__dirname, "../../index.html"), "utf8");

describe("link preview tags (WhatsApp, Telegram, X)", () => {
  it("has the full Open Graph and Twitter set with ABSOLUTE image and url placeholders", () => {
    for (const tag of ["og:title", "og:description", "og:url", "og:image", "og:image:alt"]) expect(html).toContain(`property="${tag}"`);
    expect(html).toContain('property="og:image" content="__KX_SITE_URL__/og-image.png"');
    expect(html).toContain('property="og:url" content="__KX_SITE_URL__/ar"'); // Arabic is the default language: the shell shares the /ar URL, the app rewrites og:url, canonical and og:locale for /en at runtime
    expect(html).toContain('name="twitter:image" content="__KX_SITE_URL__/og-image.png"');
    expect(html).not.toMatch(/property="og:image" content="\//);
  });
  it("carries the language-aware share tags for BOTH languages (og:locale ar default, en alternate, canonical) and no stray root URL", () => {
    expect(html).toContain('property="og:locale" content="ar_AR"');
    expect(html).toContain('property="og:locale:alternate" content="en_US"');
    expect(html).toContain('rel="canonical" href="__KX_SITE_URL__/ar"');
    expect(html).not.toContain('content="__KX_SITE_URL__/"');
  });
  it("sets html lang and dir from the URL prefix first, then the stored choice, then Arabic (never Accept-Language), before any module loads", () => {
    expect(html).toContain('/^\\/(ar|en)(\\/|$)/i.exec(location.pathname)');
    expect(html).toContain('localStorage.getItem("kx-lang")');
    expect(html).not.toMatch(/navigator\.language/);
  });
  it("ships the icons the chat apps read (PNG, not only SVG)", () => {
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"');
    expect(html).toContain('href="/favicon-32.png"');
  });
  it("the boot script runs: URL prefix beats stored, stored beats default, default is Arabic, blocked storage never throws", () => {
    const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)![1]!;
    const run = (pathname: string, stored: string | null, blocked = false) => {
      const root = { lang: "", dir: "", classList: { add() {} } };
      const ls = { getItem: () => { if (blocked) throw new Error("blocked"); return stored; } };
      new Function("localStorage", "location", "document", script)(ls, { pathname }, { documentElement: root });
      return `${root.lang}/${root.dir}`;
    };
    expect(run("/", null)).toBe("ar/rtl");
    expect(run("/doctors/1", "en")).toBe("en/ltr");
    expect(run("/en/doctors/1", "ar")).toBe("en/ltr");
    expect(run("/ar", "en")).toBe("ar/rtl");
    expect(run("/en/x", null, true)).toBe("en/ltr");
    expect(run("/x", null, true)).toBe("ar/rtl");
    expect(run("/x", "fr")).toBe("ar/rtl");
  });
});
