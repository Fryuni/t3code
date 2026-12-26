# ADR 0014: Open project PRs from thread menus

- Status: accepted
- Date: 2026-10-09
- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

Opening the PR page without a project filter can load PRs across hundreds of
projects, and finding the project in the filter can itself be cumbersome. The
fork adds **Show project's PRs** beside **Project settings** in the thread and
new-thread context menus, including sidebar draft rows. This gives users a
direct path to find a PR and start a thread on it. Upstream deleted the legacy sidebar
([pingdotgg/t3code#21039](https://github.com/pingdotgg/t3code/pull/21039)), and the fork's
entry there went with it. Upstream then trimmed the sidebar thread row menu and moved project
settings and filters out of it into the project controls
([pingdotgg/t3code#53110](https://github.com/pingdotgg/t3code/pull/53110)). The fork's entry
sat beside **Project settings**, so it left that menu too; the thread header menu and the
draft menus keep it.

The [shared navigation hook](../../apps/web/src/hooks/useOpenPullRequestList.ts)
opens the existing PR page with the source thread or draft's exact project and
environment in the URL before the list loads. It uses that physical project rather
than the sidebar's logical project group, since a group can include several
checkouts or environments. Other list preferences are retained, but the saved host
filter is cleared so a previous project's host cannot exclude the target's PRs.
The page's existing filters remain the way to change or clear the scope.

This applies to web and desktop. Mobile's PR list
([pingdotgg/t3code#18126](https://github.com/pingdotgg/t3code/pull/18126)) has no such shortcut.
Upstream lists the open thread's menu actions in the command palette
([pingdotgg/t3code#40742](https://github.com/pingdotgg/t3code/pull/40742)), so the header menu's
entry is a palette row too; `CommandPaletteThreadActions` maps its `git-pull-request` icon to
upstream's `PullRequestGlyph`. The shortcut is available to read-only clients and is shown only when the target environment
advertises PR support; it reuses the existing list API and capability.
Selection rechecks that the exact project still exists and its environment is
connected and supports PRs, since a menu can outlive its target and the PR page
treats unavailable scopes as a request for a broader list. Connection state must
be checked separately: project and capability data remain cached after disconnect.

The same hook backs the sidebar's **Pull requests** button and the command palette's
**Open pull requests**, which open the page scoped to the project the sidebar is
filtered by. They resolve the filter's logical group to a member whose environment
supports PRs, and are disabled with a reason while no member can, or while project
snapshots are still loading and cannot yet show a saved filter is gone. Upstream's sidebar
buttons now share one tooltip ([pingdotgg/t3code#42671](https://github.com/pingdotgg/t3code/pull/42671)),
which a disabled button never opens, so the disabled **Pull requests** button sits in a focusable
wrapper that shows the reason. Upstream lets
the sidebar filter several projects at once
([pingdotgg/t3code#25284](https://github.com/pingdotgg/t3code/pull/25284)), but the PR
page filters by one, so a filter of several opens the page unscoped, as upstream does.
Upstream's sidebar reads a filter on an archived project as all projects
([pingdotgg/t3code#26154](https://github.com/pingdotgg/t3code/pull/26154)), so these entry
points open the page unscoped for it too. Upstream's **Issues** button and palette entry
beside them ([pingdotgg/t3code#19260](https://github.com/pingdotgg/t3code/pull/19260)) keep
upstream's unscoped navigation; this record covers only PRs.

Upstream lets the sidebar hide machines
([#25069](https://github.com/pingdotgg/t3code/pull/25069)). Exclude their checkouts
when choosing which member of a filtered project opens the PR list.

When updating from upstream, preserve navigation to the exact project and
environment before any list request. Retire this fork addition when upstream
provides equivalent shortcuts in both the thread and new-thread menus, and the sidebar
scoping when upstream's PR entry points follow the sidebar filter.
