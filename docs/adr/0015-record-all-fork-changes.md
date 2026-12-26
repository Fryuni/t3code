# ADR 0015: Record every fork change in an ADR

Keep [the ADR requirement](../../AGENTS.md#documentation) when syncing upstream.
Each remaining difference needs a reason and guidance on what to preserve or
remove. Compare fork `main` with its merge base with upstream `main`, not with
unmerged releases. Fold follow-ups into the decision they change. Remove records
when upstream replaces the behavior; Git history keeps the old rationale.

Keep distinct regression coverage even after adopting upstream implementations,
notably Forgejo publishing and PR routing across duplicate checkouts and
environments. Older fork suites that predate the mock ban use upstream's
[legacy list](../../oxlint-plugin-t3code/legacy-mock-soup-allowlist.json).
Remove their entries as suites are retired or rewritten; don't add new exemptions.
