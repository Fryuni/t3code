# ADR 0004: Prefer the thread's checkout when opening PR URLs

- Status: superseded by upstream ([pingdotgg/t3code#46287](https://github.com/pingdotgg/t3code/pull/46287))
- Date: 2026-09-21
- Tracking: [Fryuni/t3code#29](https://github.com/Fryuni/t3code/issues/29)
- Compared with upstream: `pingdotgg/t3code` at `0d349bda35` (2026-12-17)

Upstream opens PR links through a URL-based
[shared opener](../../apps/web/src/lib/openPullRequestLink.ts), which selects the
first project whose repository matches the URL, as decided by each host's client
definition. In the fork, links opened beside
a thread prefer that thread's project when it matches the URL.

Repository identity alone cannot choose between two local checkouts of the same
repository. The PR panel treats a PR as the thread's own only when it opened under
the thread's project; under the other checkout, the thread's own PR, including
the rows of its linked-PR list, reads as somebody else's branch. Preferring the
thread's matching project keeps the PR associated with the checkout the user is
working in. This preference applies within the thread's environment, since
project IDs can repeat across environments; it never overrides a repository
mismatch. The fork preserves upstream's environment and capability boundaries
rather than borrowing a matching checkout from another server.

Upstream then moved link resolution into the client-runtime's
[`resolveChangeRequestLinkTarget`](../../packages/client-runtime/src/changeRequestLinks.ts),
whose `projectId` is tried first, and mobile passes the project a link came from
([pingdotgg/t3code#24738](https://github.com/pingdotgg/t3code/pull/24738)). That is
this preference, so the fork dropped its own reordering when it synced onto upstream
`6ffde5ba3` and keeps upstream's. The web opener does not pass `projectId` upstream,
so the fork's remaining change is one line: beside a thread, the web passes that
thread's project. Upstream later wrapped that resolution in an `openPullRequest`
closure that commit links fall back to
([pingdotgg/t3code#19941](https://github.com/pingdotgg/t3code/pull/19941)); the
line lives in that closure. Upstream then moved the resolution into
`pullRequestLinkPanelTarget`, which the thread's PR panel also calls to read a PR ahead
when the pointer rests on its link
([pingdotgg/t3code#32911](https://github.com/pingdotgg/t3code/pull/32911)). That helper
takes an optional `projectId`, and the panel passes its thread's project, so the read-ahead
warms the same project the click opens. Mobile, which now opens PR links in the app too, follows
upstream unchanged. Forgejo instance matching uses the shared rules from
[ADR 0002](0002-forgejo-repository-identity.md), so checkout preference cannot
collapse distinct ports or case-sensitive mounts.

**Implemented upstream:** [pingdotgg/t3code#46287](https://github.com/pingdotgg/t3code/pull/46287)
made the web opener pass the thread's project to `pullRequestLinkPanelTarget`, whose `projectId`
is now required, and the thread's PR panel passes its own. The fork keeps upstream's code. Its
only remaining piece is the behavior test
[`openPullRequestLink.behavior.browser.test.tsx`](../../apps/web/src/lib/openPullRequestLink.behavior.browser.test.tsx),
kept as a check on upstream's preference. It stubs the opener's thread read along with its
project read, because a connection catalog load during a busy test run can replace the seeded
thread. Upstream's web shell now opens a blank tab and navigates it through a link
([pingdotgg/t3code#51777](https://github.com/pingdotgg/t3code/pull/51777)), so the external-link
case reads the URL from that link. Drop the test if it gets in the way of a sync.
