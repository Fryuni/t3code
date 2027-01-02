# ADR 0036: One project owns a cross-project worktree thread

One-off work across repositories must not change project settings or future drafts.
The starting project owns permissions and cleanup. Only explicit selections may add
repositories from other active projects on the same server. Use real paths to scope
discovery, then require an exact registered or rediscovered path so aliases work
without admitting arbitrary links. Remembered choices stay local.

Unrelated repositories have no useful common layout. Reuse upstream task folders
with a null anchor (stored as an empty string): every checkout, even the owner's,
is a child of a plain directory. For case-insensitive basename collisions, resolve
the whole group using safe primary-remote names or reject it before creation.
Skip root-dependent links and scripts. Use the owner's resolved ref, the stored
base for siblings, and the same required selection for isolated children.

On merge, keep upstream's cancellation tracking and remove only branches created by
the launch. Retain the checkout record through whole-folder cleanup so resume restores
all explicitly selected repositories, even those the owner does not track. Keep
upstream's optional discovery and restore rules for ordinary task folders.

Use upstream's platform-aware folder comparison (d0b4ed1e46) before classifying a
selection as cross-project. Keep each checkout's HEAD for recovery even if the
owner defines a layout command, since that command never runs for this layout.

Never let Git walk up from the plain parent into an enclosing repository for status,
branch sync, actions or checkpoints. Preserve branch and path when metadata is
unavailable, and allow turn diffs independently of path access. Rewind needs an absent
parent baseline, real child snapshots and visible read failures. Retire this layout
when upstream supports equivalent per-thread selection, isolation and restoration.

Upstream `2aa04a00a7` provides `detect({ failUnreadable: true })` with a retry
for checkpoint reads. Use it in place of the fork's separate strict probe.
Keep the enclosing-checkout exclusion even on cached hits. Delegation to
another project (`f43e8aa5c9`) uses that project's own root and defaults,
independently of a parent's explicit repository selection.
