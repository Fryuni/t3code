# ADR 0008: Start threads on existing branches

Upstream creates a branch even when `branch` is omitted. **Check out in worktree**
instead sends `createBranch: false` with an explicit `baseRef` so users can continue
unfinished work. Gate the choice on `existingBranchWorktree`: old servers silently
ignore unknown keys. Preserve the flag through drafts, mobile delivery and MCP launch.

- Never infer a branch from defaults, a detached HEAD or a draft's previous machine.
  Skip speculative worktree creation, automatic naming and **Start from remote**.
  A PR checkout replaces the choice. Fan-out, isolation and task folders need new
  branches; recurring tasks cannot count on an existing branch being free.
- Before creating a thread, reject incompatible options, non-branches and branches held
  by another checkout. Prune only the specified branch's stale registration. Repeat
  resolution during preparation so retries reuse a branch already created.
- Prefer an exact local name. For a remote ref, reuse the corresponding local branch
  only if it tracks that ref; otherwise refuse a collision. If absent, fetch and create
  a tracking branch. Never resurrect a missing remote branch from stale local data.
  Rollback may delete only branches created by this launch.

On merge, keep upstream's normal launch, recovery and **New thread on branch** actions.
The server's single-result lookup relies on [exact-first search](0009-choose-where-new-worktrees-start.md).
Retire this mode when upstream supports both local and remote branch checkout in a new worktree.

Use upstream's retry ownership checks (`f742d62653`) and staged-change
protection (`62a7f1bc60`) even for an existing branch. Only a checkout
claimed by this attempt can be removed on cancellation.
A failed post-checkout hook can leave an existing branch checked out too.
Remember that checkout for the same launch without claiming its branch
for deletion.
