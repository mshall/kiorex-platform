// Regenerates the browser and install icons of the patient and ops web from the Kiorly mark. Run from apps/web: node scripts/make-icons.mjs (needs Playwright Chromium).
import { chromium } from 'playwright'; import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The founder icon keeps its own colours (Indigo / Ocean / Coral): it sits on a white tile, never recoloured.
const mark = readFileSync(path.join(web, 'public/brand/kiorly-icon.svg'), 'utf8');
const tile = (size, scale, radius) => `<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px;border-radius:${radius}px;background:#FFFFFF;display:flex;align-items:center;justify-content:center">${mark.replace('<svg ', `<svg style="width:${size * scale}px" `)}</div></body>`;
const br = await chromium.launch(); const p = await br.newPage();
const png = async (size, scale, radius) => { await p.setViewportSize({ width: size, height: size }); await p.setContent(tile(size, scale, radius)); return p.screenshot({ type: 'png', omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }); };
const out = { 'favicon-32.png': await png(32, 0.9, 6), 'apple-touch-icon.png': await png(180, 0.8, 0), 'pwa/icon-192.png': await png(192, 0.8, 36), 'pwa/icon-512.png': await png(512, 0.8, 96), 'pwa/maskable-192.png': await png(192, 0.62, 0), 'pwa/maskable-512.png': await png(512, 0.62, 0) };
const small = out['favicon-32.png']; // an .ico holding the one PNG
const ico = Buffer.alloc(22); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4); ico[6] = 32; ico[7] = 32; ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(small.length, 14); ico.writeUInt32LE(22, 18);
out['favicon.ico'] = Buffer.concat([ico, small]);
await br.close();
for (const [f, b] of Object.entries(out)) writeFileSync(path.join(web, 'public', f), b);
copyFileSync(path.join(web, 'public/brand/kiorly-icon.svg'), path.join(web, 'public/favicon.svg'));
console.log('icons written');
