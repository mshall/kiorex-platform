// Regenerates public/og-image.png (link preview of the patient site: logo plus the three claims). Run: node scripts/make-og-image.mjs (needs Playwright Chromium).
import { chromium } from 'playwright'; import { readFileSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); const pub = path.resolve(here, '../public');
const b64 = (f, t) => `data:${t};base64,${readFileSync(path.join(pub, f)).toString('base64')}`;
const THEMES = { light: { file: 'og-image.png', logo: 'brand/kiorly-logo.svg', bg: 'linear-gradient(135deg,#F8FAFC,#EEF0FB)', pill: '#FFFFFF', ink: '#111827', line: '#3730A322', url: '#4B5568', dots: ['#3730A3', '#0369A1', '#E8735E'] },
  dark: { file: 'og-image-dark.png', logo: 'brand/kiorly-logo-dark.svg', bg: 'linear-gradient(135deg,#101322,#191D30)', pill: '#22273D', ink: '#F1F5F9', line: '#30364D', url: '#A8B3CF', dots: ['#6366F1', '#38BDF8', '#E8735E'] } };
const br = await chromium.launch(); const p = await br.newPage({ viewport: { width: 1200, height: 630 } });
for (const t of Object.values(THEMES)) {
  const logo = readFileSync(path.join(pub, t.logo), 'utf8');
  const html = `<html><head><style>@font-face{font-family:P;src:url(${b64('fonts/plus-jakarta-sans-600.woff2', 'font/woff2')});font-weight:600}
body{margin:0;width:1200px;height:630px;background:${t.bg};font-family:P;position:relative;overflow:hidden}
.logo{position:absolute;left:0;right:0;top:92px;display:flex;justify-content:center}.logo svg{height:230px;width:auto}
.claims{position:absolute;left:60px;right:60px;top:410px;display:flex;gap:18px;justify-content:center}
.c{padding:16px 28px;border-radius:999px;background:${t.pill};color:${t.ink};font-size:29px;font-weight:600;border:2px solid ${t.line};display:flex;align-items:center;gap:12px}
.c i{width:14px;height:14px;border-radius:50%;display:block}.url{position:absolute;top:520px;width:100%;text-align:center;font-size:26px;color:${t.url}}
.bar{position:absolute;left:0;bottom:0;height:12px;width:100%;background:linear-gradient(90deg,${t.dots[0]} 50%,${t.dots[1]} 50% 80%,${t.dots[2]} 80%)}</style></head><body>
<div class="logo">${logo}</div><div class="claims"><div class="c"><i style="background:${t.dots[0]}"></i>Verified, not just listed</div><div class="c"><i style="background:${t.dots[1]}"></i>Real slots</div><div class="c"><i style="background:${t.dots[2]}"></i>Know the fee upfront</div></div>
<div class="url">Book trusted doctors · احجز مع أطباء موثّقين</div><div class="bar"></div></body></html>`;
  await p.setContent(html); await p.waitForTimeout(500); writeFileSync(path.join(pub, t.file), await p.screenshot({ type: 'png' }));
}
await br.close(); console.log('og images written');
