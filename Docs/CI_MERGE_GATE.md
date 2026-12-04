# CI merge gate for kiorex-platform (OB-20 / D-2)

Status (4 Dec 2026): `main` is **not protected** (`gh api repos/mshall/kiorex-platform/branches/main/protection` answers 404). PR #1 and PR #2 were merged
without checks. Turning protection on is a repository setting, so the founder sets it; this file is the rule until then and the exact command to apply it.

## Rule

Nothing reaches `main` unless every job of `.github/workflows/ci.yml` is green on that commit:

| Check (GitHub name) | Job id |
|---|---|
| `secrets` | secrets (gitleaks) |
| `api` | lint, typecheck, unit, integration on Postgres, contract and flag-OFF tests, OpenAPI current and valid |
| `workspaces` | lint and typecheck of every workspace |
| `security + edge-case specs` | security-edge |
| `web, ops, widget, public site (unit, build, budgets, bundle hygiene)` | web-apps |
| `deep links + widget (Playwright)` | playwright-hermetic |
| `SEO audit + Lighthouse (public site)` | site-audit |

- No `[skip ci]` on a commit that changes code. `[skip ci]` is for documentation-only commits.
- A red `main` is fixed before anything else is merged (fix forward, never force-push).
- Agents and people run the CI steps locally before pushing (`npm run lint --workspaces --if-present`, `npm run typecheck --workspaces --if-present`, `npm run test:unit -w apps/api`, `npm run test:integration -w apps/api` against a private Postgres, `npm run test:contract`, `npm run test:flag-off`, `npm run openapi:export` with no diff).

## Founder: apply branch protection

Run this once (needs admin on the repository). It requires the seven checks above on an up-to-date branch, blocks force-push and deletion, and applies to admins too.

```bash
gh api -X PUT repos/mshall/kiorex-platform/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["secrets", "api", "workspaces", "security + edge-case specs", "web, ops, widget, public site (unit, build, budgets, bundle hygiene)", "deep links + widget (Playwright)", "SEO audit + Lighthouse (public site)"] },
  "enforce_admins": true,
  "required_pull_request_reviews": null,
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

Note: with required checks, a direct push of an unchecked commit to `main` is refused; agents then push a branch, open a pull request and merge only when the checks pass.
