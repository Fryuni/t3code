# ADR 0035: Older fork test suites stay on upstream's legacy mock allowlist

- Status: accepted
- Date: 2026-12-12
- Compared with upstream: `pingdotgg/t3code` at `6bd2189cd3` (2026-12-19)

Upstream now bans `vi.mock`, `vi.doMock` and `Layer.mock` in tests with the
`t3code/no-mock-soup-in-tests` lint rule
([pingdotgg/t3code#53201](https://github.com/pingdotgg/t3code/pull/53201)). Suites written
before the ban are listed in
[`legacy-mock-soup-allowlist.json`](../../oxlint-plugin-t3code/legacy-mock-soup-allowlist.json),
and the list shrinks as they move to Story tests or scenarios.

Five fork-only suites written before the ban mock modules or services, so they are on that
list too:

- `LinuxLegacySafeStorage.test.ts` ([ADR 0021](0021-migrate-legacy-desktop-catalog-keys.md))
- `BranchToolbarBranchSelector.pendingBranch.browser.test.tsx` ([ADR 0008](0008-start-threads-on-existing-branches.md))
- `SidebarChrome.browser.test.tsx` ([ADR 0014](0014-open-project-prs-from-thread-menus.md))
- `openPullRequestLink.behavior.browser.test.tsx` ([ADR 0004](0004-shared-pull-request-opening.md))
- `ForgejoSourceControlProvider.namespaces.test.ts` ([ADR 0003](0003-forgejo-pull-request-parsing-and-sync.md))

Upstream migrated the server suites to real services and shared fixtures. Keep the
fork's assertions on those fixtures, including real session issuance for proxy tests
and the stored task folder for checkpoint tests. No server exemptions are needed.

Rewriting them only to satisfy the rule would add fork churn with no change in behavior.
New fork tests follow the ban. When updating from upstream, keep these entries in the
list. Remove an entry when its suite is rewritten without mocks or deleted.
