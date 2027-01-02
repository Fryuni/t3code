# ADR 0028: Worktree cleanup and shared ownership

Upstream already reclaims ignored output by default and recognizes Git 2.56's broken
gitfile error (former ADRs 0012 and 0027). Keep its checks and removal through the
owning repository. Two independent exceptions remain.

## Discard local changes

**Never** under **Keep worktrees with local changes** lets eligible worktrees expire
despite stray edits. It forces removal of tracked edits, untracked and ignored files,
including submodule files, in single worktrees and task folders. Scratch files are
untracked. Preserve branches, thread history and all other safeguards, including
activity, locks, branch and HEAD checks, nested repositories and unpushed submodule
commits. Skip worktrees removed elsewhere during inspection, not our own failures.

Use a separate `worktreeDiscardLocalChanges` boolean and capability: an unknown enum
value breaks upstream settings decoders. Offer it only when every selected server
supports it. Older clients see the underlying keep level; preserve the flag on unrelated
writes, clear it on a level change and disable it when policy locks the keep level.

## Shared checkout

Reviews and follow-up threads can leave a worktree without a single owner. In that
case require every thread to settle independently and count from the last settlement.
Keep it if projects differ or another checkout in the task folder is in use. Recheck
membership, activity and settlement before removal. Leave upstream's single-owner
subagent and side-chat rules and settle scripts alone.

On merge, retire each exception only when upstream covers it. In particular, waiting
for the last open thread before running a settle script does not ensure cleanup.

Upstream `ba0ec3c84d` supplies both mobile cleanup editors and their shared
settings logic. Use those editors. Map **Never** to the separate flag only
when every target supports it, and clear the flag on any other choice.
Keep upstream's branch and commit recovery for removed worktrees.

Use upstream's safe defaults for unreadable settings (`4ea92bc9f4`).
Turn off the fork's discard flag there too. Keep upstream's HEAD recovery
for detached worktrees when removing an eligible checkout.
