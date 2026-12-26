# ADR 0036: One project owns a cross-project worktree thread

- Status: accepted
- Date: 2026-12-13
- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

A one-off change across projects should leave project settings and future drafts alone.
The starting project owns the thread, its permissions and its cleanup policy. The draft
can opt into repositories registered under other active projects on the same server.
The picker discovers repositories on disk even when a project has no cached discoveries.
At launch, use real paths to find the source projects to rescan, then require the exact
registered or freshly discovered path. This preserves workspace-file aliases while
excluding links that lead outside the source.

Remembered choices must match live local folders. Only explicit draft selections can
cross project boundaries. Leave layout validation to the server when the client cannot
classify those paths.
Isolated child threads inherit the sibling list and use the owning checkout for their base.

Reuse the multi-repository task folder and its recorded checkouts. Unrelated projects
can share no useful parent directory, so a missing layout anchor means one checkout
per repository directly under the agent's working directory. The store encodes that as
an empty string in the existing non-null column. The owning repository is also a child.
Keep local folder names where unique. For a case-insensitive collision, use the safe
repository name from each checkout's primary Git remote when available. Resolve the
whole group so selection order never decides which checkout keeps the local name.
Reject any remaining collision before creating worktrees.
Do not link files from the original projects or run layout, setup or settle scripts
that assume a particular root. Keep the record after background cleanup so resuming
the thread restores the same layout. The sidebar uses that record to distinguish
a plain parent folder from a removed worktree when Git reports no repository.
Keep the stored branch and path if the lookup fails or the viewer lacks filesystem access.
Turn diffs remain available independently of permission to read checkout paths.
If the worktrees directory itself lives in a repository, Git walks up to that checkout.
Exclude it from status, branch sync, Git actions and checkpoint detection at the plain
parent. Rewind needs a missing baseline for that parent and real snapshots for the
children. Preserve Git read failures as errors so rewind cannot silently skip a checkout.

Upstream prepares checkpoint indexes while the user composes
([#57169](https://github.com/pingdotgg/t3code/pull/57169)). Keep its independent
Git probe so cancelling preparation cannot cancel submission. Both cached and
speculative probes must exclude the enclosing repository before taking a snapshot.

Use upstream's cancellation tracking for every checkout, including the owner's
([pingdotgg/t3code#54668](https://github.com/pingdotgg/t3code/pull/54668)). Record the
mapped name as soon as Git claims the checkout. Rollback must only delete branches
this launch created.

Upstream now includes more than eight repositories in a delegated worktree
([#58763](https://github.com/pingdotgg/t3code/pull/58763)) and can skip broken
discoveries ([#58937](https://github.com/pingdotgg/t3code/pull/58937)). Use that
uncapped selection at the project root. A cross-project parent's sibling list
was explicitly chosen, so those checkouts stay required.

Keep upstream’s stored base branch for repositories added later
([#60870](https://github.com/pingdotgg/t3code/pull/60870)). It is independent of the
layout anchor. Siblings use that normalized base, while the owning checkout uses
the project’s resolved starting ref even when it sits under a plain parent.

Upstream can leave out an unreadable discovery during creation
([#64953](https://github.com/pingdotgg/t3code/pull/64953)) and forget deleted
or recloned discoveries on restore ([#64975](https://github.com/pingdotgg/t3code/pull/64975)).
Keep both for ordinary task folders. Each checkout in a cross-project thread
was selected explicitly, so restore every missing checkout even if the
owning project does not track it.

When updating from upstream, preserve the single owner, opt-in selection and whole-folder
cleanup and restore. Drop this layout if upstream provides equivalent per-thread selection.
