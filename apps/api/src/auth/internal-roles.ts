/**
 * Internal back-office roles (founder request 3 Dec 2026): one role per department and per brand, each landing on its own dashboard in the ops console.
 * ONE table for the guard, the dashboards API, the console (apps/ops/src/lib/roleAccess.ts mirrors it) and the role-matrix test (test/internal-roles.int.spec.ts),
 * so they cannot drift: the test fails when the console table, the snapshot in Docs/INTERNAL_ROLES.md or the live route table disagree with this file.
 *
 *   brand    kiorex = the Kiorex marketplace back office (admin.<env>.kiorex.com); kiorly = the Kiorly products back office (admin.<env>.kiorly.com)
 *   scoped   DENY BY DEFAULT: the token reaches only the routes listed in `allow` (the list REPLACES `@Roles` for it, like the Kiorly roles of ADR-062).
 *            Roles that existed before this table (super_admin, ops_admin, finance, support, growth_admin) keep their `@Roles` behaviour and are not scoped.
 *   dashboards  what the role may open under GET admin/internal/dashboards/:key (the service checks it; super_admin opens all of them for both brands).
 *
 * Kiorly roles never mix with Kiorex roles in one sign-in (FORBIDDEN_MIXED_ROLES, ADR-062), so every kiorly_* department role belongs to the Kiorly family.
 * No dashboard returns patient identifiers; support lookups are masked and audited, and every dashboard view is audited.
 */
export type Brand = 'kiorex' | 'kiorly';
/** Console that owns a flag or a tenant: the Kiorex marketplace (admin.<env>.kiorex.com) or Kiorly for Business (admin.<env>.kiorly.com). */
export type ConsoleOwner = 'marketplace' | 'business';
export type Department = 'super' | 'operations' | 'marketing' | 'sales' | 'finance' | 'legal' | 'hr' | 'support' | 'growth';
export const DASHBOARDS = ['operations', 'marketing', 'sales', 'finance', 'legal', 'hr', 'support', 'access-review'] as const;
export type DashboardKey = (typeof DASHBOARDS)[number];
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export interface AllowRoute { m: Method; path: string; pending?: boolean }

export interface InternalRole { role: string; brand: Brand; department: Department; scoped: boolean; dashboards: readonly DashboardKey[]; stepUp?: boolean; allow: readonly AllowRoute[] }

const g = (path: string, pending = false): AllowRoute => ({ m: 'GET', path, ...(pending ? { pending } : {}) });
const p = (path: string, pending = false): AllowRoute => ({ m: 'POST', path, ...(pending ? { pending } : {}) });

/** Every internal role may read who it is and open the dashboards the service grants it. */
const BASE: readonly AllowRoute[] = [g('auth/me'), g('admin/internal/me'), g('admin/internal/dashboards/:key')];

/** SEO settings (src/seo-settings, agreed with the SEO work on 3 Dec 2026): per-surface access is checked in that service (kiorex-marketplace: marketing; kiorly-site: kiorly_marketing; robots and redirects maker-checker). */
const SEO_SETTINGS: readonly AllowRoute[] = [
  g('admin/seo-settings/:surface'), g('admin/seo-settings/:surface/:section/versions'), p('admin/seo-settings/:surface/:section'),
  p('admin/seo-settings/:surface/versions/:id/approve'), p('admin/seo-settings/:surface/versions/:id/reject'), p('admin/seo-settings/:surface/versions/:id/withdraw'),
  p('admin/seo-settings/:surface/:section/rollback'), p('admin/seo-settings/:surface/:section/validate'),
];
const SEO_QUALITY: readonly AllowRoute[] = [g('admin/growth/seo-automation/overview'), g('admin/growth/seo-automation/reports'), g('admin/growth/seo-automation/indexation'), g('admin/growth/seo-automation/vitals')];
const CAMPAIGNS_READ: readonly AllowRoute[] = [g('admin/growth/campaigns'), g('admin/growth/campaigns/:id'), g('admin/growth/campaigns/:id/report')];
/** Patient feedback engine (contracts 1.64.0): marketing edits the rating questions and tags per provider type (AR/EN); moderation stays with operations. */
const REVIEW_QUESTIONS: readonly AllowRoute[] = [g('admin/feedback/config/:type'), { m: 'PUT', path: 'admin/feedback/config/:type' }];
const LEADS_READ: readonly AllowRoute[] = [g('admin/leads'), g('admin/leads/summary'), g('admin/leads/:id'), g('admin/partner-leads'), g('admin/partner-leads/funnel')];
const SEAL_VERIFY: readonly AllowRoute[] = [g('admin/audit-integrity/verify'), g('admin/comms/audit/verify')];
const STAFF: readonly AllowRoute[] = [g('admin/internal/staff'), p('admin/internal/staff'), p('admin/internal/staff/:id/offboard'), g('admin/internal/access-reviews'), p('admin/internal/access-reviews')];
const LOOKUP: readonly AllowRoute[] = [g('admin/internal/support/lookup')];
const LEGAL_ACTIONS: readonly AllowRoute[] = [p('admin/internal/legal/seal-verify')];
/** Plan prices: read + propose/preview/withdraw (approve stays super_admin / pricing_publisher). */
const PLANS_PROPOSE: readonly AllowRoute[] = [
  g('admin/kiorly-plans'), p('admin/kiorly-plans/prices/preview'), g('admin/kiorly-plans/proposals'),
  p('admin/kiorly-plans/proposals'), p('admin/kiorly-plans/proposals/:id/withdraw'), p('admin/kiorly-plans/clinic/:planId/prices'),
];
/** Delegated publish of a pending price proposal (still two-person vs the proposer). */
const PLANS_PUBLISH: readonly AllowRoute[] = [
  p('admin/kiorly-plans/proposals/:id/approve'), p('admin/kiorly-plans/proposals/:id/reject'),
];
/** Marketplace commission drafts (money ledger stays finance/super_admin). */
const MX_COMMISSION_DRAFT: readonly AllowRoute[] = [
  g('admin/commissions/marketplace'), p('admin/commissions/marketplace/drafts'), p('admin/commissions/marketplace/:id/submit'),
  p('admin/commissions/marketplace/:id/withdraw'), p('admin/commissions/marketplace/preview'), g('admin/commissions/capabilities'),
];

/** Identity Governance Center. The service limits each steward to its own domain; every approval also needs a fresh step-up on the route. */
const IDENTITY_STEWARD: readonly AllowRoute[] = [
  p('identity/practitioners'), p('identity/facilities'), p('identity/organizations'), p('identity/branches'), p('identity/workforce'), p('identity/facilities/:id/operator'),
  g('identity/records/:type/:id'), p('identity/records/:type/:id/status'), p('identity/resolve'),
  p('identity/organizations/:id/units'), p('identity/units/:id/deactivate'), p('identity/disputes'), p('identity/disputes/:id/resolve'),
  p('identity/registrations'), p('identity/registrations/:id/revoke'), p('identity/mappings'), p('identity/mappings/:id/status'),
  g('identity/governance/queues'), p('identity/governance/duplicates/scan'), g('identity/governance/duplicates'), p('identity/governance/duplicates/:id/dismiss'),
  p('identity/governance/proposals/merge'), p('identity/governance/proposals/unmerge'), p('identity/governance/proposals/correction'),
  g('identity/governance/proposals/:id'), p('identity/governance/proposals/:id/approve'), p('identity/governance/proposals/:id/reject'),
  p('identity/migration/dry-runs'), g('identity/migration/runs'), g('identity/migration/runs/:id/summary'), g('identity/migration/runs/:id'),
  p('identity/migration/runs/:id/proposals'), p('identity/migration/proposals/:id/approve'),
];

const ALL_DASHBOARDS = DASHBOARDS;
const put = (path: string): AllowRoute => ({ m: 'PUT', path });
/** Flag routes of the Business super admin. The controller narrows every one of them to Business-owned flags (403 FORBIDDEN_CONSOLE_SCOPE otherwise). Gate evidence is a human act with a fresh step-up; each console records it only for the flags it owns (gates D/F/G stay closed until a human records them). */
const BUSINESS_FLAG_ROUTES: readonly AllowRoute[] = [
  g('admin/flags'), put('admin/flags/:key/values'), put('admin/flags/:key/gate'), p('admin/flags/:key/gate/revoke'), put('admin/gates/:gateId'), put('admin/flags/products/:product'), g('admin/flags/requests'), p('admin/flags/requests/:id/approve'), p('admin/flags/requests/:id/reject'), p('admin/flags/requests/:id/review'),
  g('admin/flags/emergency-reviews/overdue'), g('admin/flags/audit'), g('admin/flags/propagation'), g('admin/gates'),
];

export const INTERNAL_ROLES: readonly InternalRole[] = [
  // ── Kiorex marketplace ──
  { role: 'super_admin', brand: 'kiorex', department: 'super', scoped: false, dashboards: ALL_DASHBOARDS, allow: [] },
  { role: 'ops_admin', brand: 'kiorex', department: 'operations', scoped: false, dashboards: ['operations'], allow: [] },
  { role: 'finance', brand: 'kiorex', department: 'finance', scoped: false, dashboards: ['finance'], stepUp: true, allow: [] },
  { role: 'support', brand: 'kiorex', department: 'support', scoped: false, dashboards: ['support'], allow: [] },
  { role: 'growth_admin', brand: 'kiorex', department: 'growth', scoped: false, dashboards: ['marketing'], allow: [] },
  { role: 'marketing', brand: 'kiorex', department: 'marketing', scoped: true, dashboards: ['marketing'], allow: [...BASE, ...SEO_SETTINGS, ...SEO_QUALITY, ...CAMPAIGNS_READ, ...REVIEW_QUESTIONS, ...PLANS_PROPOSE, ...MX_COMMISSION_DRAFT] },
  /** Delegated publisher for plan prices (maker-checker): may approve/reject proposals; never edits site content alone. */
  { role: 'pricing_publisher', brand: 'kiorex', department: 'marketing', scoped: true, dashboards: ['marketing'], allow: [...BASE, ...PLANS_PROPOSE, ...PLANS_PUBLISH] },
  { role: 'sales', brand: 'kiorex', department: 'sales', scoped: true, dashboards: ['sales'], allow: [...BASE, ...LEADS_READ, g('admin/growth/corporate/accounts'), g('admin/commissions/summary')] },
  { role: 'legal', brand: 'kiorex', department: 'legal', scoped: true, dashboards: ['legal'], stepUp: true, allow: [...BASE, ...SEAL_VERIFY, ...LEGAL_ACTIONS] },
  { role: 'hr', brand: 'kiorex', department: 'hr', scoped: true, dashboards: ['hr', 'access-review'], stepUp: true, allow: [...BASE, ...STAFF] },
  { role: 'identity_provider_steward', brand: 'kiorex', department: 'operations', scoped: true, dashboards: [], allow: [...BASE, ...IDENTITY_STEWARD] },
  { role: 'identity_org_steward', brand: 'kiorex', department: 'operations', scoped: true, dashboards: [], allow: [...BASE, ...IDENTITY_STEWARD] },
  { role: 'identity_workforce_steward', brand: 'kiorex', department: 'operations', scoped: true, dashboards: [], allow: [...BASE, ...IDENTITY_STEWARD] },
  // ── Kiorly for Business: its OWN super admin (founder request 12 Dec 2026), strictly separate from the marketplace super_admin ──
  // Deny by default: only the routes below. Flags are limited to Business-owned products in the control-plane controller (flagOwner). Every flag change needs the MFA step-up on the route.
  { role: 'business_super_admin', brand: 'kiorly', department: 'super', scoped: true, dashboards: ALL_DASHBOARDS, stepUp: true, allow: [...BASE, ...BUSINESS_FLAG_ROUTES, ...STAFF, ...LEADS_READ, ...PLANS_PROPOSE, g('admin/providers'), g('admin/fee-statements'), g('admin/commissions/policy'), g('admin/kiorly-markets'), ...SEAL_VERIFY] },
  // ── Kiorly products (kiorly_ops and kiorly_admin are the ADR-062 roles; their routes stay in kiorly-roles.ts) ──
  { role: 'kiorly_admin', brand: 'kiorly', department: 'operations', scoped: true, dashboards: ['operations'], allow: [...BASE] },
  { role: 'kiorly_ops', brand: 'kiorly', department: 'operations', scoped: true, dashboards: ['operations'], allow: [...BASE] },
  { role: 'kiorly_marketing', brand: 'kiorly', department: 'marketing', scoped: true, dashboards: ['marketing'], allow: [...BASE, ...SEO_SETTINGS, ...PLANS_PROPOSE] },
  { role: 'kiorly_sales', brand: 'kiorly', department: 'sales', scoped: true, dashboards: ['sales'], allow: [...BASE, ...LEADS_READ] },
  { role: 'kiorly_finance', brand: 'kiorly', department: 'finance', scoped: true, dashboards: ['finance'], stepUp: true, allow: [...BASE, g('admin/fee-statements'), g('admin/commissions/policy')] },
  { role: 'kiorly_legal', brand: 'kiorly', department: 'legal', scoped: true, dashboards: ['legal'], stepUp: true, allow: [...BASE, ...LEGAL_ACTIONS] },
  { role: 'kiorly_hr', brand: 'kiorly', department: 'hr', scoped: true, dashboards: ['hr', 'access-review'], stepUp: true, allow: [...BASE, ...STAFF] },
  { role: 'kiorly_support', brand: 'kiorly', department: 'support', scoped: true, dashboards: ['support'], allow: [...BASE, ...LOOKUP] },
];
// Kiorex support reaches the masked lookup through @Roles on the route (support is not scoped).

export const INTERNAL_ROLE_NAMES: readonly string[] = INTERNAL_ROLES.map((r) => r.role);
const BY_ROLE = new Map(INTERNAL_ROLES.map((r) => [r.role, r]));
export const internalRole = (role: string): InternalRole | undefined => BY_ROLE.get(role);
/** Kiorex department roles that are deny-by-default (Kiorly ones are handled with the Kiorly family). */
export const KIORLY_SCOPED_ROLES: readonly string[] = INTERNAL_ROLES.filter((r) => r.brand === 'kiorex' && r.scoped).map((r) => r.role);
export const KIORLY_DEPARTMENT_ROLES: readonly string[] = INTERNAL_ROLES.filter((r) => r.brand === 'kiorly' && r.role !== 'kiorly_ops' && r.role !== 'kiorly_admin').map((r) => r.role);
/** Roles that keep plain `@Roles` behaviour (a token holding one of them is decided by `@Roles` OR by the allow-list of its scoped roles). */
export const BROAD_ROLES: readonly string[] = INTERNAL_ROLES.filter((r) => !r.scoped).map((r) => r.role);

const norm = (s: string): string => s.split('/').filter(Boolean).join('/');
export const allowKey = (m: string, path: string): string => `${m} ${norm(path)}`;
const ALLOW_BY_ROLE = new Map(INTERNAL_ROLES.map((r) => [r.role, new Set(r.allow.map((a) => allowKey(a.m, a.path)))]));

/** True when one of the scoped roles of the token lists this route. */
export const scopedAllows = (roles: readonly string[], routeKey: string | undefined): boolean =>
  !!routeKey && roles.some((r) => internalRole(r)?.scoped === true && ALLOW_BY_ROLE.get(r)!.has(routeKey));
export const hasKiorlyScopedRole = (roles: readonly string[]): boolean => roles.some((r) => KIORLY_SCOPED_ROLES.includes(r));
export const hasBroadRole = (roles: readonly string[]): boolean => roles.some((r) => BROAD_ROLES.includes(r));

/** Dashboards a token may open, per brand. super_admin: all of the Kiorex marketplace; business_super_admin: all of Kiorly for Business. Never both (separate consoles). */
export function dashboardsOf(roles: readonly string[]): Array<{ key: DashboardKey; brand: Brand; role: string }> {
  const out: Array<{ key: DashboardKey; brand: Brand; role: string }> = []; const seen = new Set<string>();
  for (const r of roles) {
    const ir = internalRole(r); if (!ir) continue;
    const brands: Brand[] = [ir.brand]; // the marketplace super_admin opens the Kiorex dashboards only; Business has its own super admin
    for (const b of brands) for (const k of ir.dashboards) { const id = `${b}:${k}`; if (!seen.has(id)) { seen.add(id); out.push({ key: k, brand: b, role: r }); } }
  }
  return out;
}
export const canOpenDashboard = (roles: readonly string[], key: string, brand: string): boolean => dashboardsOf(roles).some((d) => d.key === key && d.brand === brand);
/** Flag products owned by Kiorly for Business (the provider products). Everything else (kiorex, kiorex-account, all) is owned by the marketplace console. */
export const BUSINESS_FLAG_PRODUCTS: readonly string[] = ['kiorly-clinic', 'kiorly-nurse', 'kiorly-pharmacy', 'kiorly-lab', 'kiorly-dental', 'kiorly-radiology'];
export const flagOwner = (product: string): ConsoleOwner => (BUSINESS_FLAG_PRODUCTS.includes(product) ? 'business' : 'marketplace');
/** Console of the flag admin a token belongs to (a mixed token never gets this far: FORBIDDEN_MIXED_ROLES). */
export const flagConsoleOf = (roles: readonly string[]): ConsoleOwner | null =>
  roles.includes('business_super_admin') ? 'business' : roles.includes('super_admin') || roles.includes('ops_admin') ? 'marketplace' : null;
/** Departments whose actions need a fresh MFA step-up (acr=urn:kiorex:acr:mfa, auth_time within 5 minutes). */
export const STEP_UP_ROLES: readonly string[] = INTERNAL_ROLES.filter((r) => r.stepUp).map((r) => r.role);

/** The role matrix as the markdown table of Docs/INTERNAL_ROLES.md (the role-matrix test regenerates it and fails when the doc drifted). */
export function roleMatrixTable(): string {
  const head = '| Role | Brand | Department | Deny by default | Step-up | Dashboards | Routes beyond @Roles |\n|---|---|---|---|---|---|---|';
  const rows = INTERNAL_ROLES.map((r) => `| \`${r.role}\` | ${r.brand} | ${r.department} | ${r.scoped ? 'yes' : 'no'} | ${r.stepUp ? 'yes' : 'no'} | ${r.dashboards.join(', ')} | ${r.allow.length} |`);
  return [head, ...rows].join('\n');
}

/** Flag product to owning console, as the markdown table of Docs/INTERNAL_ROLES.md (the role-matrix test fails when the doc drifted). */
export function flagConsoleTable(products: readonly string[]): string {
  const head = '| Flag product | Owning console | Super admin who may change it | Host |\n|---|---|---|---|';
  const rows = [...products].sort().map((p) => (flagOwner(p) === 'business'
    ? `| \`${p}\` | Kiorly for Business | \`business_super_admin\` | admin.<env>.kiorly.com |`
    : `| \`${p}\` | Kiorex marketplace | \`super_admin\` | admin.<env>.kiorex.com |`));
  return [head, ...rows].join('\n');
}
