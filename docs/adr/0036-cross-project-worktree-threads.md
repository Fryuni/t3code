# ADR 0036: One project owns a cross-project worktree thread

- Status: accepted
- Date: 2026-12-13

A one-off change across projects should leave project settings and future drafts alone.
The starting project owns the thread, its permissions and its cleanup policy. The draft
can opt into repositories registered under other active projects on the same server.
The server checks those paths again at launch.

Reuse the multi-repository task folder and its recorded checkouts. Unrelated projects
can share no useful parent directory, so a missing layout anchor means one checkout
per basename directly under the agent's working directory. The store encodes that as
an empty string in the existing non-null column. The owning repository is also a child.
Do not link files from the original projects or run layout, setup or settle scripts
that assume a particular root. Keep the record after background cleanup so resuming
the thread restores the same layout.

When updating from upstream, preserve the single owner, opt-in selection and whole-folder
cleanup and restore. Drop this layout if upstream provides equivalent per-thread selection.
