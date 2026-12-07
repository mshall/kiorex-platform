import { beforeEach, describe, expect, it } from "vitest";
import { applyLangHead } from "./langHead";
import { SHARE_META } from "./shareMeta";

describe("applyLangHead share tags", () => {
  beforeEach(() => {
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    document.head.innerHTML = `
      <meta property="og:url" content="https://test.kiorex.com/ar" />
      <meta property="og:title" content="old" />
      <meta property="og:description" content="old" />
      <meta name="description" content="old" />
      <link rel="canonical" href="https://test.kiorex.com/ar" />
    `;
  });

  it("on the landing home, rewrites Open Graph and description into English", () => {
    applyLangHead("en", { pathname: "/en" });
    expect(document.documentElement.lang).toBe("en");
    expect(document.documentElement.dir).toBe("ltr");
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute("content")).toBe(SHARE_META.en.ogTitle);
    expect(document.querySelector('meta[property="og:description"]')?.getAttribute("content")).toBe(SHARE_META.en.ogDescription);
    expect(document.querySelector('meta[name="description"]')?.getAttribute("content")).toBe(SHARE_META.en.description);
    expect(document.querySelector('meta[property="og:locale"]')?.getAttribute("content")).toBe("en_US");
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://test.kiorex.com/en");
  });

  it("on a deep path, updates url/locale but does not overwrite landing share copy", () => {
    applyLangHead("en", { pathname: "/en/search" });
    expect(document.querySelector('meta[property="og:url"]')?.getAttribute("content")).toBe("https://test.kiorex.com/en/search");
    expect(document.querySelector('meta[property="og:title"]')?.getAttribute("content")).toBe("old");
  });
});
