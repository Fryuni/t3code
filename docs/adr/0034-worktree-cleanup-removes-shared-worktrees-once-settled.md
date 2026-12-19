# ADR 0034: Worktree cleanup removes shared worktrees once every thread is settled

- Status: accepted
- Date: 2026-11-29
- Compared with upstream: `pingdotgg/t3code` at `e437d05703` (2026-12-19)

Upstream's storage cleanup keeps any worktree that several threads use without one
owning thread, reporting "Shared by N threads". A subagent or side chat chain under one
thread has an owner; two top-level threads, a fork, or a subagent whose parent is
elsewhere do not. The fork owner often starts a second thread in a finished thread's
worktree (a review, a conflict fix), so those worktrees were never removed, even long
after every thread in them had settled.

[Storage cleanup](../../apps/server/src/storageCleanup.ts) now treats such a worktree
like a single thread's once every thread in it is settled. The settled days count from
the last thread to settle, and every other rule and protection applies unchanged: all
threads idle and on the worktree's branch, no terminal or live session, the local-change
checks, and the re-check before removal, which also cancels when any thread is unsettled
or the set of threads changes. While any thread is unsettled the worktree is kept, as
upstream keeps it, and the report says "Shared by N threads, not all settled". A subagent
thread must be settled itself here; it does not inherit its parent's settlement as it
does in a worktree with one owner. A worktree whose threads belong to different projects
is still always kept, because cleanup rules are set per project and one project's rules
must not remove a worktree another project's thread uses.

Upstream now keeps a task folder while a thread bound to another checkout in it exists, since
removal takes the whole folder, and reports "Shared by N threads"
([pingdotgg/t3code#49939](https://github.com/pingdotgg/t3code/pull/49939)). The fork checks that
first and keeps it unconditional: this rule covers only threads in the same checkout.

**Implemented upstream for settle scripts.** Upstream waits for the last open thread
before running a shared worktree's settle script
([#55841](https://github.com/pingdotgg/t3code/pull/55841)). Use that implementation.
Storage cleanup still needs the separate all-settled check for groups without an owner.

Drop this if upstream removes shared worktrees itself; keep it otherwise.
