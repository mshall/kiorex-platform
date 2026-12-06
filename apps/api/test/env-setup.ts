process.env.NODE_ENV = 'test';
import { testDatabaseUrl } from './db-url';
// Full --runInBand suite: TRUNCATE + flag seed in harness.reset() can exceed the 30s default late in the run.
jest.setTimeout(120_000);
process.env.DATABASE_URL = testDatabaseUrl();
process.env.JOBS_ENABLED = 'false';
process.env.PSP_MODE = 'sandbox-fake';
// 3 s, not 400 ms: under full-suite load the in-process fake Clinic can take longer than 400 ms to answer, which turned a normal call into a timeout and a 503
// (gate D financial-invariants, 3 Dec 2026). Tests that need an unresponsive Clinic use the fake's hang modes, which wait this long.
process.env.KIORLY_TIMEOUT_MS = '3000';
process.env.OIDC_ISSUER = 'http://localhost:4400';
process.env.OIDC_AUDIENCE = 'kiorex-api';
// per-run private vault directory (like the per-run database): two jest runs on one machine must not share encrypted files
process.env.STORAGE_LOCAL_DIR = `.data/test-vault-${process.pid}`;

// MSG-REAL / launch guide 13.4: tests may exercise real adapters against fake vendors; production ignores this flag (common/providers/mode-guard.ts). Gate tests unset it.
process.env.INTEGRATION_MODES_EXEMPT = 'true';
