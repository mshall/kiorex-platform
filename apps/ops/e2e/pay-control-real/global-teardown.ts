import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Stops the private API and issuer after the run (PCC_KEEP=1 leaves them up to look around). The database stays until the next run recreates it. */
const here = path.dirname(fileURLToPath(import.meta.url));
export default async function globalTeardown() {
  if (process.env.PCC_KEEP === "1") return;
  execFileSync(process.execPath, [path.join(here, "stack.mjs"), "down"], { cwd: path.resolve(here, "../.."), stdio: ["ignore", "inherit", "inherit"] });
}
