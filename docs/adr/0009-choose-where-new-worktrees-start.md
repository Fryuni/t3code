# ADR 0009: Choose where new worktrees start

Projects integrating on `dev` or `next` should not need a manual base selection for
every thread. For a new branch, web, desktop and mobile prefer the explicit selection,
then the project's `defaultThreadBaseBranch`, then the repository default, then the
checked-out branch. Keep a configured name even if paginated refs omit it. Apply late
workspace defaults only to an untouched draft seed; never switch a local checkout to it.

This is a project-only override, not an environment or `t3.json` setting. Clients send
`baseRef`; keep upstream defaults for agent launches, handoffs and schedules. Never
seed [an existing branch checkout](0008-start-threads-on-existing-branches.md).

On merge, keep upstream's remote selection and fetch. Retain the fetched ref and short
SHA in setup progress and warn on fallback to a local base. Rank exact names ahead of
partial matches across all ref segments before pagination, preserving upstream order
within each group and the unfiltered fast path. Existing-branch lookup requests only
the first result per ref kind. Drop each customization when upstream provides it.

Upstream `0c1bd6318d` now shares repository default selection and preserves a
chosen base when Auto balance cannot read refs. Use both. Only new branches
inherit a base when changing machines. Both mobile clients use upstream's
worktree text drafts so saving or clearing the project base preserves other
edits on the page.
