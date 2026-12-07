// Language-specific SPA shells for /ar and /en so WhatsApp/Telegram/X crawlers (no JS) get the correct Open Graph locale.
// Runs after `vite build` (CSP already applied). Meta/title/dir only — no Playwright.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, "../dist");
const indexPath = path.join(dist, "index.html");
if (!existsSync(indexPath)) {
  console.warn("[share-shells] skipped: dist/index.html missing");
  process.exit(0);
}

const SHARE = {
  ar: {
    lang: "ar",
    dir: "rtl",
    locale: "ar_AR",
    altLocale: "en_US",
    path: "/ar",
    title: "كيوريكس | احجز طبيبًا موثّقًا ومواعيد حقيقية",
    description:
      "كيوريكس: احجز موعدًا مع طبيب موثّق، شاهد المواعيد الحقيقية من جدول العيادة والسعر قبل الحجز. أطباء وعيادات ومعامل وصيدليات وزيارات فيديو في مكان واحد — مصر والشرق الأوسط.",
    ogTitle: "كيوريكس | طبيب موثّق · موعد حقيقي · السعر قبل الحجز",
    ogDescription:
      "اعثر على أطباء وعيادات موثّقة، شاهد المواعيد المتاحة من جدول العيادة نفسها، واعرف الرسوم قبل أن تحجز. رعاية أوضح للمرضى في مصر.",
    imageAlt: "كيوريكس: أطباء موثّقون، مواعيد حقيقية، والسعر ظاهر مسبقًا",
    keywords:
      "كيوريكس, حجز طبيب, موعد عيادة, طبيب موثّق, مواعيد حقيقية, حجز أونلاين, عيادات مصر, معامل, صيدليات, زيارة فيديو",
  },
  en: {
    lang: "en",
    dir: "ltr",
    locale: "en_US",
    altLocale: "ar_AR",
    path: "/en",
    title: "Kiorex | Book verified doctors with real slots",
    description:
      "Kiorex: find verified doctors and clinics, see real availability from the clinic schedule, and know the fee before you book. Doctors, labs, pharmacies and video visits in one place — Egypt and the Middle East.",
    ogTitle: "Kiorex | Verified doctors · Real slots · Fee upfront",
    ogDescription:
      "Find verified doctors and clinics, see open slots from the clinic’s own schedule, and know the fee before you book. Clearer care booking for patients in Egypt.",
    imageAlt: "Kiorex: verified doctors, real slots, the fee shown upfront",
    keywords:
      "Kiorex, book a doctor, clinic appointment, verified doctor, real availability, online booking, Egypt clinics, labs, pharmacies, video visit",
  },
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function applyShare(html, m, origin) {
  let out = html;
  out = out.replace(/<html\b[^>]*>/, `<html lang="${m.lang}" dir="${m.dir}">`);
  out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(m.title)}</title>`);
  const setMeta = (attr, key, content) => {
    const re = new RegExp(`<meta\\s+${attr}="${key}"\\s+content="[^"]*"\\s*/?>`, "i");
    const tag = `<meta ${attr}="${key}" content="${esc(content)}" />`;
    if (re.test(out)) out = out.replace(re, tag);
    else out = out.replace("</head>", `    ${tag}\n  </head>`);
  };
  setMeta("name", "description", m.description);
  setMeta("name", "keywords", m.keywords);
  setMeta("property", "og:title", m.ogTitle);
  setMeta("property", "og:description", m.ogDescription);
  setMeta("property", "og:locale", m.locale);
  setMeta("property", "og:image:alt", m.imageAlt);
  setMeta("name", "twitter:title", m.ogTitle);
  setMeta("name", "twitter:description", m.ogDescription);
  out = out.replace(/property="og:url"\s+content="[^"]*"/, `property="og:url" content="${origin}${m.path}"`);
  out = out.replace(/rel="canonical"\s+href="[^"]*"/, `rel="canonical" href="${origin}${m.path}"`);
  out = out.replace(
    /property="og:locale:alternate"[^>]*>/,
    `property="og:locale:alternate" content="${m.altLocale}" data-kx-alt="${m.altLocale}" />`,
  );
  return out;
}

const shell = readFileSync(indexPath, "utf8");
const originMatch = shell.match(/property="og:url"\s+content="(https?:\/\/[^"/]+)/);
const origin = originMatch?.[1] ?? "";

for (const [lang, meta] of Object.entries(SHARE)) {
  const file = `prerender/${lang}/home.html`;
  const outPath = path.join(dist, file);
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, applyShare(shell, meta, origin));
  console.log(`[share-shells] /${lang} -> dist/${file}`);
}
