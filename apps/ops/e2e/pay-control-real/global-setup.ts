import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Every run starts from the same state: stack.mjs up recreates the private database (migrations and the dev flag registry), starts the issuer and the API,
 * and seed.cts loads pay-core's fixtures through the API. The maker-checker tests change the configuration in force, so a rerun on an old database would
 * not be the same test. The compiled API is reused when present (PCC_REBUILD=1 compiles it again). PCC_PG must point at a PRIVATE Postgres server.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const ops = path.resolve(here, "../..");
export default async function globalSetup() {
  if (!process.env.PCC_PG) throw new Error("PCC_PG is required: a private Postgres server, e.g. postgresql://postgres:postgres@127.0.0.1:56941 (never :5433)");
  const built = existsSync(path.join(ops, "test-results/pay-control-real/.state/api-dist/main.js"));
  const env = { ...process.env, ...(built && process.env.PCC_REBUILD !== "1" ? { PCC_SKIP_BUILD: "1" } : {}) };
  execFileSync(process.execPath, [path.join(here, "stack.mjs"), "up"], { cwd: ops, env, stdio: ["ignore", "inherit", "inherit"] });
  execFileSync(process.execPath, ["-r", "ts-node/register/transpile-only", path.join(here, "seed.cts")], { cwd: path.resolve(ops, "../api"), env: process.env, stdio: ["ignore", "inherit", "inherit"] });
}
