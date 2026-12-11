# Identity duplicate matching: evaluation on synthetic data

Evidence: FIXTURE_TESTED. Synthetic data only; these figures say nothing about real registry data.

Source: `apps/api/src/organization-registry/matching-eval.unit.spec.ts`, which runs the same `candidatePairs` function the governance scan runs.

Set: 1,030 practitioner records with 400 true duplicate pairs and deliberate namesakes.

| Strength | Candidates | Correct | Precision |
|---|---|---|---|
| STRONG (same authority and number) | 120 | 120 | 100% |
| WEAK (same name and specialty) | 300 | 240 | 80% |

Recall over true pairs: 360 of 400 (90%).

What is missed: the same person recorded under another number with another specialty (name candidates are scoped by specialty). What is wrong among WEAK candidates: namesakes.
Consequence for operation: a candidate is only a suggestion. No candidate of either strength is merged without a proposal, evidence and a second person.

Before real data: re-measure on an authorized, labelled sample; Arabic transliteration variants in real data are wider than the generator's.

## Migration dry-run report

`GET /api/v1/identity/migration/runs/{id}/summary` returns totals per record kind and decision, the apply plan, records that share an identifier inside the batch,
and ambiguous records with their candidates. It carries local and canonical ids only. A dry run writes nothing outside the run itself. Applying stays launch-locked.

## Regional identity

Records carry a market, identifiers are namespaced by market and authority, and a merge across markets is refused (cross-market identities are linked by registering an identifier).
Not built: regional registries or identity vaults, per-country retention, and cross-region association. Nothing here is a data-residency or regulatory approval.
