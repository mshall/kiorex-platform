import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * OB-15 / OB-21 on the real stack. Reuses the Payment Control Center's private-stack launcher (e2e/pay-control-real/stack.mjs: a fresh private database,
 * the dev flag registry, a local RS256 issuer, the API built from this checkout) with its own database (kx_pops_real), then seed.mjs creates synthetic
 * applications, cases, runs and agents through the API. PCC_PG must point at a PRIVATE Postgres server.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const ops = path.resolve(here, "../..");
export default async function globalSetup() {
  if (!process.env.PCC_PG) throw new Error("PCC_PG is required: a private Postgres server, e.g. postgresql://postgres:postgres@127.0.0.1:56941 (never :5433)");
  const built = existsSync(path.join(ops, "test-results/pay-control-real/.state/api-dist/main.js"));
  const env = { ...process.env, PCC_DB: "kx_pops_real", ...(built && process.env.PCC_REBUILD !== "1" ? { PCC_SKIP_BUILD: "1" } : {}) };
  execFileSync(process.execPath, [path.resolve(here, "../pay-control-real/stack.mjs"), "up"], { cwd: ops, env, stdio: ["ignore", "inherit", "inherit"] });
  execFileSync(process.execPath, [path.join(here, "seed.mjs")], { cwd: ops, env, stdio: ["ignore", "inherit", "inherit"] });
}
