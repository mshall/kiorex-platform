// Copies this app's launch assets from the shared brand kit (_brand/dist/products/kiorly/expo, built by `cd _brand && npm run build`).
// Never redraw or recolour the logo here: change it in the brand kit. KIORLY_BRAND_DIR points at a kit outside the usual folder.
import { copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const brand = [process.env.KIORLY_BRAND_DIR, join(here, "../../_brand"), join(here, "../../../_brand"), join(here, "../../../../_brand")].find((d) => d && existsSync(join(d, "dist/products/kiorly/expo")));
if (!brand) { console.error("brand kit not found - keeping the committed assets"); process.exit(0); }
for (const [from, to] of [["icon.png", "icon.png"], ["adaptive-foreground.png", "adaptive-icon.png"], ["splash-icon.png", "splash-icon.png"], ["splash-icon-dark.png", "splash-icon-dark.png"], ["favicon.png", "favicon.png"], ["notification-icon.png", "notification-icon.png"]]) {
  copyFileSync(join(brand, "dist/products/kiorly/expo", from), join(here, "../assets", to));
}
console.log("assets copied from", brand);
