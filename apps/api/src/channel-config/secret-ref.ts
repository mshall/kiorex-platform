import { signV4 } from '../common/providers/vendors/sigv4';

/**
 * Secret REFERENCES. Channel configuration never holds a secret value: only a reference such as
 *   aws-sm:/kiorex/prod/stripe-secret-key            AWS Secrets Manager (secret id = the path; optional `#jsonKey` picks a key of a JSON secret)
 *   huawei-csms:/kiorex/prod/stripe-secret-key       Huawei Cloud CSMS (secret name = the path with `/` replaced by `-`; `#jsonKey` likewise)
 *   env:STRIPE_SECRET_KEY                            an environment variable the platform injected (ECS / CCE secret injection; also the local-dev route)
 *   secret:/kiorex/prod/stripe-secret-key            the store this DEPLOYMENT binds (SECRET_STORE = aws-sm | huawei-csms), same grammar as @kiorex/engines secretStore
 *   /kiorex/prod/stripe-secret-key                   a bare path is REFUSED (scenario J, J-OPEN-1, 3 Dec 2026): the store must be named, never an implied AWS
 * Path convention `/{product}/{env}/{purpose}` (same as pay/psp-config.ts `secretRef`). The resolver is injected with backends, so tests use fakes and nothing here calls a real
 * vendor on its own. Values are returned to the caller that asked and never logged: `describeRef` / `redact` are what status pages and logs use.
 */
export type SecretStore = 'aws-sm' | 'huawei-csms' | 'env';
export interface ParsedSecretRef { store: SecretStore; path: string; jsonKey?: string; raw: string }

const PATH = /^\/[a-z0-9][a-z0-9_-]{0,63}\/[a-z0-9][a-z0-9_-]{0,63}\/[a-z0-9][a-z0-9_-]{0,127}$/i;
const ENV = /^[A-Z][A-Z0-9_]{1,127}$/;
const KEY = /^[A-Za-z0-9_.-]{1,64}$/;

/** The store `secret:` references go to, from deployment configuration only (SECRET_STORE). Undefined = none bound: a `secret:` reference then has no backend (fail closed). */
export const boundSecretStore = (env: Record<string, string | undefined> = process.env): Exclude<SecretStore, 'env'> | undefined => (env.SECRET_STORE === 'aws-sm' || env.SECRET_STORE === 'huawei-csms' ? env.SECRET_STORE : undefined);

export function parseSecretRef(raw: unknown, env: Record<string, string | undefined> = process.env): ParsedSecretRef | null {
  if (typeof raw !== 'string' || raw.length > 300) return null;
  const hash = raw.indexOf('#'); const body = hash < 0 ? raw : raw.slice(0, hash); const jsonKey = hash < 0 ? undefined : raw.slice(hash + 1);
  if (jsonKey !== undefined && !KEY.test(jsonKey)) return null;
  const neutral = /^secret:(.+)$/.exec(body);
  if (neutral) { const bound = boundSecretStore(env); return PATH.test(neutral[1]) ? { store: bound ?? ('unbound' as SecretStore), path: neutral[1], ...(jsonKey ? { jsonKey } : {}), raw } : null; }
  const m = /^(aws-sm|huawei-csms|env):(.+)$/.exec(body);
  if (m) {
    const store = m[1] as SecretStore; const rest = m[2];
    if (store === 'env') return ENV.test(rest) && jsonKey === undefined ? { store, path: rest, raw } : null;
    return PATH.test(rest) ? { store, path: rest, ...(jsonKey ? { jsonKey } : {}), raw } : null;
  }
  return null; // a bare path names no store: refused
}
export const isSecretRef = (v: unknown): boolean => parseSecretRef(v) !== null;

/** Heuristic for "this looks like a credential value, not a reference": vendor key prefixes and long opaque tokens. Used to refuse inline secrets (names only in the error). */
export function looksLikeSecretValue(v: string): boolean {
  if (parseSecretRef(v)) return false;
  return /^(sk|rk|pk)_(test|live)_/.test(v) || /^whsec_/.test(v) || /^egy_(sk|pk)_/.test(v) || /^(AKIA|ASIA)[A-Z0-9]{12,}/.test(v) || /^EAA[A-Za-z0-9]{20,}/.test(v) || /^AC[a-f0-9]{32}:/.test(v) || /^[A-Za-z0-9+/_=-]{32,}$/.test(v) && !/^[a-z]+(-[a-z]+)*$/.test(v) && !v.includes('.');
}

export const redact = (v: string | null | undefined): string => (v ? `[redacted:${v.length}]` : '[unset]');

export interface SecretBackend { readonly store: SecretStore; get(path: string): Promise<string | null> }
export class SecretResolutionError extends Error {
  constructor(public readonly ref: string, public readonly code: 'NO_BACKEND' | 'NOT_FOUND' | 'BACKEND_ERROR' | 'BAD_REF' | 'BAD_JSON_KEY') { super(`SECRET_${code}: ${ref}`); this.name = 'SecretResolutionError'; }
}

export interface ResolverOptions { ttlMs?: number; now?: () => number }
export class SecretResolver {
  private cache = new Map<string, { until: number; value: string }>();
  private readonly byStore = new Map<SecretStore, SecretBackend>();
  constructor(backends: SecretBackend[], private readonly opt: ResolverOptions = {}) { for (const b of backends) this.byStore.set(b.store, b); }
  hasBackend(store: SecretStore) { return this.byStore.has(store); }
  /** Value of a reference. Throws SecretResolutionError (reference only, never a value). */
  async resolve(raw: string): Promise<string> {
    const ref = parseSecretRef(raw); if (!ref) throw new SecretResolutionError(String(raw).slice(0, 80), 'BAD_REF');
    const now = (this.opt.now ?? Date.now)(); const hit = this.cache.get(ref.raw);
    if (hit && hit.until > now) return hit.value;
    const backend = this.byStore.get(ref.store); if (!backend) throw new SecretResolutionError(ref.raw, 'NO_BACKEND');
    let v: string | null;
    try { v = await backend.get(ref.path); } catch { throw new SecretResolutionError(ref.raw, 'BACKEND_ERROR'); }
    if (v === null || v === '') throw new SecretResolutionError(ref.raw, 'NOT_FOUND');
    if (ref.jsonKey) { try { const j = JSON.parse(v); const x = j?.[ref.jsonKey]; if (typeof x !== 'string' || !x) throw 0; v = x; } catch { throw new SecretResolutionError(ref.raw, 'BAD_JSON_KEY'); } }
    this.cache.set(ref.raw, { until: now + (this.opt.ttlMs ?? 300_000), value: v });
    return v;
  }
  /** Presence only (status pages): never returns the value. */
  async describe(raw: string): Promise<{ ref: string; store: SecretStore | null; state: 'SET' | 'MISSING' | 'NO_BACKEND' | 'ERROR' | 'INVALID' }> {
    const ref = parseSecretRef(raw); if (!ref) return { ref: String(raw).slice(0, 80), store: null, state: 'INVALID' };
    try { await this.resolve(raw); return { ref: ref.raw, store: ref.store, state: 'SET' }; }
    catch (e) { const c = (e as SecretResolutionError).code; return { ref: ref.raw, store: ref.store, state: c === 'NOT_FOUND' || c === 'BAD_JSON_KEY' ? 'MISSING' : c === 'NO_BACKEND' ? 'NO_BACKEND' : 'ERROR' }; }
  }
  clear() { this.cache.clear(); }
}

export class EnvSecretBackend implements SecretBackend {
  readonly store = 'env' as const;
  constructor(private readonly env: Record<string, string | undefined> = process.env) {}
  async get(name: string) { return (this.env[name] ?? '') || null; }
}

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * AWS Secrets Manager over HTTPS (SigV4, no SDK): POST secretsmanager.<region>.amazonaws.com  X-Amz-Target: secretsmanager.GetSecretValue {SecretId}. Credentials come from the task role
 * (`credentials()` reads the container credentials endpoint / instance profile in the platform wiring; tests pass fixed ones). `baseUrl` is overridden to a local mock in contract tests.
 */
export class AwsSecretsManagerBackend implements SecretBackend {
  readonly store = 'aws-sm' as const;
  constructor(private readonly o: { region: string; credentials: () => Promise<{ accessKeyId: string; secretAccessKey: string; sessionToken?: string }>; fetchImpl?: FetchLike; baseUrl?: string; /** prefix for the secret id, e.g. none */ idFor?: (path: string) => string }) {}
  async get(path: string): Promise<string | null> {
    const url = this.o.baseUrl ?? `https://secretsmanager.${this.o.region}.amazonaws.com`;
    const body = JSON.stringify({ SecretId: (this.o.idFor ?? ((p) => p.replace(/^\//, '')))(path) });
    const c = await this.o.credentials();
    const headers = { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'secretsmanager.GetSecretValue' };
    const signed = signV4({ method: 'POST', url, body, region: this.o.region, service: 'secretsmanager', accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, sessionToken: c.sessionToken, headers });
    const res = await (this.o.fetchImpl ?? fetch)(url, { method: 'POST', headers: { ...headers, ...signed }, body });
    if (res.status === 400) { const j: any = await res.json().catch(() => ({})); if (String(j?.__type ?? '').includes('ResourceNotFoundException')) return null; throw new Error('aws-sm 400'); }
    if (!res.ok) throw new Error(`aws-sm ${res.status}`);
    const j: any = await res.json();
    return typeof j?.SecretString === 'string' ? j.SecretString : null;
  }
}

/**
 * Huawei Cloud CSMS (Cloud Secret Management Service): GET https://csms.<region>.myhuaweicloud.com/v1/{project_id}/secrets/{secret_name}/versions/latest with `X-Auth-Token` (IAM token from the
 * workload's agency, supplied by `token()`). The response carries `version.secret_string`. The path `/kiorex/prod/stripe-secret-key` is stored as secret name `kiorex-prod-stripe-secret-key`
 * (CSMS names allow letters, digits, `-`, `_`, `.` only). Egypt production runs on Huawei: this is the same reference grammar as AWS.
 */
export class HuaweiCsmsBackend implements SecretBackend {
  readonly store = 'huawei-csms' as const;
  constructor(private readonly o: { region: string; projectId: string; token: () => Promise<string>; fetchImpl?: FetchLike; baseUrl?: string }) {}
  static secretName(path: string) { return path.replace(/^\//, '').replace(/\//g, '-'); }
  async get(path: string): Promise<string | null> {
    const base = this.o.baseUrl ?? `https://csms.${this.o.region}.myhuaweicloud.com`;
    const url = `${base}/v1/${encodeURIComponent(this.o.projectId)}/secrets/${encodeURIComponent(HuaweiCsmsBackend.secretName(path))}/versions/latest`;
    const res = await (this.o.fetchImpl ?? fetch)(url, { method: 'GET', headers: { 'x-auth-token': await this.o.token(), accept: 'application/json' } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`csms ${res.status}`);
    const j: any = await res.json();
    return typeof j?.version?.secret_string === 'string' ? j.version.secret_string : null;
  }
}
