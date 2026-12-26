# ADR 0014: Scope the PR list before opening it

- Status: accepted

Opening every project's PRs can trigger hundreds of unnecessary reads. On web
and desktop, **Show project's PRs** in the thread header, palette and draft
menus targets the exact checkout and environment, not the logical project group.
Allow read-only access. Recheck connection, project and PR support at selection:
a stale menu must not fall through to a broader list.

The sidebar and palette's general PR commands follow a single active sidebar
filter. Choose a visible PR-capable group member. Disable with a reason if none
qualifies or snapshots cannot yet establish that a saved group is gone. Multiple,
archived or absent scopes open unfiltered because the page accepts one project.

Keep [shared navigation](../../apps/web/src/hooks/useOpenPullRequestList.ts) setting
the scope before the first request, clearing the previous host but retaining other
preferences. Retire each shortcut or filter override as upstream supplies it.
