# Agents

<!-- kiorex-handoff:begin -->
## Kiorex and Kiorly: read the workspace handoff first
- Start with `_docs/LLM_HANDOFF.md` in the workspace repo `mshall/kiorex-workspace` (canonical handoff), then its `AGENT_ONBOARDING_PROMPT.md`, and the engine, event and flow registries in `platform/traceability/`.
- This repo: Kiorex marketplace, Pay, growth, ops. Push to `main` (omit `[skip ci]`) → product `ci` → **Deploy to kx-test** (ECR + CDN + host release). Prefer GitHub Actions over laptop `docker`/`deploy.sh` polls. Map: workspace `_docs/environments/GITHUB_ACTIONS_KX_TEST_DEPLOY.md`. Test: `npm run typecheck`, `npm test` (private DB, API port 4000, web 5180).
- Rules: no laptop AWS deploy polls, no real credentials or PHI, providers stay mock, never touch Dr Ahmed's live data, additive migrations, evidence labels only (BUILT, FIXTURE_TESTED, DEPLOYED, UNVERIFIED...), fetch and rebase before pushing, never force-push. Acquisition flags stay OFF until counsel/pilot.
<!-- kiorex-handoff:end -->
