# ADR 0008: Start threads on existing branches

- Status: accepted
- Date: 2026-10-04
- Tracking: [Fryuni/t3code#8](https://github.com/Fryuni/t3code/pull/8), [Fryuni/t3code#14](https://github.com/Fryuni/t3code/pull/14), [Fryuni/t3code#85](https://github.com/Fryuni/t3code/pull/85)
- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

Upstream's **New worktree** mode always creates a branch: the selected ref is
only a base, and the thread works on a fresh temporary branch that is renamed
later. A user who wants an agent on a branch that already exists, such as a
colleague's PR branch or their own unfinished work, has to create the worktree
by hand.

The fork adds **Check out in worktree** beside **New worktree** in the workspace
selector on web and desktop, and as the third step of the workspace control that mobile
cycles. It sends `createBranch: false` on the worktree
[launch strategy](../../packages/contracts/src/orchestrationV2.ts), and the server
checks out `baseRef` itself in the new worktree. It is a workspace choice rather than a
switch in the branch picker, because the two choices differ in what the branch picker
means (a base versus the branch itself), and a switch hidden in the picker left users
believing a worktree always needs a new branch. The field is explicit rather than
inferred from a missing `branch`, because a missing `branch` already means "generate
a name", and absent `createBranch` keeps every existing caller, including agents
using `t3_thread_launch`, on upstream behavior. Upstream's `delegate_task` worktree
isolation ([pingdotgg/t3code#19102](https://github.com/pingdotgg/t3code/pull/19102))
builds its own strategy from the parent's commit without these fields, so delegated
worktrees always create a branch.

A remote ref such as `origin/feature` is accepted, so a branch pushed from another
device can be continued without a second branch. The server fetches that branch, then
creates a local `feature` that tracks it and checks it out; a local `feature` that
already tracks it is checked out as is, without a fetch. A local `feature` tracking
anything else is refused rather than reused, since it may be unrelated work. The thread's
branch is the local name from the start. Fork servers from before this change reject
remote refs before the thread exists, with an error to pick a local branch, so no
new capability was added: a mixed-version setup fails loudly and recoverably, and a
second capability would need its own plumbing in every client. Upstream shortened the `t3_thread_launch` workspace description. The fork's added clause still names only local branches, since changing it needs an
`mcp-tool-use` eval run; agents can still pass a remote ref.

[`ThreadLaunchService`](../../apps/server/src/orchestration-v2/ThreadLaunchService.ts)
rejects requests it cannot honor before the thread exists: `createBranch: false`
combined with `branch` or `startFromOrigin: true`, a ref that is neither a local branch
nor a remote branch, a remote branch whose local name tracks something else, and a
branch another worktree or the project checkout already has. Preparation resolves the
branch again, and finds the local branch a crashed first attempt created, so retries do
not create it twice. Upstream now deletes the branch of a launch that fails or is
cancelled during setup ([pingdotgg/t3code#28373](https://github.com/pingdotgg/t3code/pull/28373),
[#29781](https://github.com/pingdotgg/t3code/pull/29781)). That cleanup only deletes a
branch the launch created: the local branch made for a remote ref, never a local branch
that already existed, which can hold unpushed work. The guard runs there,
before the thread exists, rather than in the git driver, which `ProviderTurnStartService`
also calls to recreate a deleted worktree. Upstream's recovery
([pingdotgg/t3code#18359](https://github.com/pingdotgg/t3code/pull/18359)) checks out the
branch when it still exists locally, then recreates it from its pushed tip on the primary
remote ([pingdotgg/t3code#26758](https://github.com/pingdotgg/t3code/pull/26758),
[#35769](https://github.com/pingdotgg/t3code/pull/35769)), and only then
starts it from the project's current branch, the remote default, or a detached HEAD.

Servers advertise the `existingBranchWorktree` environment capability. Older
servers strip unknown keys from the launch strategy and would silently create a
branch, so clients hide **Check out in worktree** unless the capability is present. Mobile's
outbox stores the choice as an optional field without bumping its schema version,
because upstream holds outbox writes at v3 so older bundles can still read them;
absent means a branch is created.

Upstream's mobile app can queue a task that checks out a pull request when it is sent
(`pullRequestReference`). That checkout replaces the queued workspace, so it also
resets the queued **Start from remote** and **Check out in worktree** choices. Upstream's
`ThreadManagementProviderInstanceDisabledError` and the fork's
`ThreadLaunchWorkspaceError` are both rejected before a thread exists, so both
release claimed attachments and both map to `invalid_request` in `t3_thread_launch`.

Multi-model fan-out always creates branches, since every model needs its own
branch and only one worktree can hold an existing one. After a background
`Cmd+Enter` submission on an existing branch, the next draft clears its branch for
the same reason. Scheduled tasks do not offer it: a recurring run would find its
branch still checked out by the previous run. **Start from remote** is hidden for
**Check out in worktree**: a remote branch with no local branch yet is fetched, and a
local branch, including one that already tracks the chosen remote branch, never is.

Upstream now checks a worktree launch before the thread exists, from the web RPC as well
as `t3_thread_launch`: its base ref must resolve, the project must be a Git repository, and
an explicit new branch name must not collide with an existing branch's path
([pingdotgg/t3code#29328](https://github.com/pingdotgg/t3code/pull/29328),
[#34279](https://github.com/pingdotgg/t3code/pull/34279)). With `createBranch: false` the
chosen branch is the base ref and no new name is given, so that check passes and the fork's
own existing-branch validation still decides. Upstream's project-folder launches record the
checkout's branch ([pingdotgg/t3code#34812](https://github.com/pingdotgg/t3code/pull/34812));
an existing-branch launch still records the branch it checks out.

Upstream now gives a launch without a branch name its project's static prefix, treats that
generated name as temporary, and flattens it when it collides with an existing branch's path
([pingdotgg/t3code#35718](https://github.com/pingdotgg/t3code/pull/35718)). An existing-branch
launch generates no name, so its branch is never flattened or renamed. Mobile now lets the
server name a new branch too, so it respects custom naming
([pingdotgg/t3code#54288](https://github.com/pingdotgg/t3code/pull/54288)). Both modes omit
`branch`. Only **Check out in worktree** sends `createBranch: false`, and it still omits
`startFromOrigin` even when the project enables it.

Upstream's `t3_thread_launch` now fills an omitted `startFromOrigin` from the project's
**Start from remote** setting ([pingdotgg/t3code#30226](https://github.com/pingdotgg/t3code/pull/30226)).
The fork skips that for `createBranch: false`, which the launch service would otherwise refuse
whenever the setting is on. Upstream also re-bases a new worktree whose recorded base ref no longer
resolves onto the remote default branch
([pingdotgg/t3code#31747](https://github.com/pingdotgg/t3code/pull/31747)); an existing-branch
checkout never reads that base, so the check is skipped for it.
Upstream's `t3_thread_launch` now refuses an explicit `branch` that already exists
([pingdotgg/t3code#31279](https://github.com/pingdotgg/t3code/pull/31279)), so agents reach an
existing branch only through `createBranch: false`, which names none. A launch that names no
workspace now gets a worktree strategy without `createBranch`
([pingdotgg/t3code#38261](https://github.com/pingdotgg/t3code/pull/38261)), so it creates a branch.

Upstream later moved the web composer's send and selection logic out of `ChatView`
([pingdotgg/t3code#23062](https://github.com/pingdotgg/t3code/pull/23062),
[#23069](https://github.com/pingdotgg/t3code/pull/23069)); the choice's state stays in
`ChatView` as `createNewBranch`, its handler lives in `useComposerSelection`, and the
send options in `useComposerSend`. `BranchToolbar` maps the workspace choice onto the
env mode and that flag. Upstream's drafts now record an explicit workspace choice, so a
draft moved to another machine takes that project's default only when the user made none
([pingdotgg/t3code#43205](https://github.com/pingdotgg/t3code/pull/43205)); choosing **Check out
in worktree** counts as one. Upstream's mobile new task flow now reuses a worktree that already
holds the chosen branch in local mode
([pingdotgg/t3code#20825](https://github.com/pingdotgg/t3code/pull/20825)); with
**Check out in worktree**, branches held by another worktree stay disabled as before.
Upstream then moved the mobile branch rows onto a shared `SelectionRow`
([pingdotgg/t3code#23924](https://github.com/pingdotgg/t3code/pull/23924)), which
receives that disabled rule. Upstream's mobile flow now derives the branch a draft shows
instead of writing it from effects
([pingdotgg/t3code#25706](https://github.com/pingdotgg/t3code/pull/25706)), so with
**Check out in worktree**, `fillNewTaskWorkspaceBranch` picks no base; it reads the
capability, so a draft on an older server still gets one. Upstream also removed editing a
queued task from the new task screen
([pingdotgg/t3code#25684](https://github.com/pingdotgg/t3code/pull/25684)), and the fork's
copy of the choice there went with it. The outbox delivery, now an app service
([pingdotgg/t3code#25678](https://github.com/pingdotgg/t3code/pull/25678)) that runs one Effect
fiber per thread ([pingdotgg/t3code#37725](https://github.com/pingdotgg/t3code/pull/37725)),
still sends and restores it.

Upstream cut T3's agent instructions and tool copy
([pingdotgg/t3code#24850](https://github.com/pingdotgg/t3code/pull/24850)), dropping
the instructions' `t3_thread_launch` examples, including the fork's existing-branch
one. Agents now learn about `createBranch: false` only from the tool's
`workspaceStrategy` description. Upstream also capped React effects per file
([pingdotgg/t3code#24964](https://github.com/pingdotgg/t3code/pull/24964)), then replaced
the cap with a rule that each effect states its reason
([pingdotgg/t3code#26161](https://github.com/pingdotgg/t3code/pull/26161)). The branch
selector keeps the effect that clears a branch another worktree holds under
**Check out in worktree**, with a reasoned exception, because that is known only once
the paginated refs load.

Upstream's projects can now cover several repositories
([pingdotgg/t3code#35925](https://github.com/pingdotgg/t3code/pull/35925)): a worktree launch in
a project that tracks Git folders, or lays out its own thread folder, makes a task folder with one
new branch in every repository. An existing branch belongs to one repository, so the launch service
refuses `createBranch: false` whenever the project plans a task folder, and web and mobile hide
**Check out in worktree** for projects that track Git repositories. Upstream also made a launch
uninterruptible once it starts committing, leaving only its branch lookup interruptible
([pingdotgg/t3code#36499](https://github.com/pingdotgg/t3code/pull/36499)); the fork's
existing-branch check runs Git before anything commits, so it stays interruptible too.

Upstream now starts naming a temporary branch while the worktree is created
([pingdotgg/t3code#36904](https://github.com/pingdotgg/t3code/pull/36904)). An existing-branch
launch never renames its branch, so it skips that early call too, even when the branch it checks
out looks like a temporary one. Upstream also stopped offering worktree modes for a folder with no
repository, such as a No project draft
([pingdotgg/t3code#41269](https://github.com/pingdotgg/t3code/pull/41269)); **Check out in
worktree** sits in the same workspace menu, so it is hidden there too.
Upstream then let the toolbar's branch value be unknown until the checkout's status loads
([pingdotgg/t3code#47434](https://github.com/pingdotgg/t3code/pull/47434)); the fork keeps a
pending existing-branch choice empty on top of that. Upstream's first browser test of the
branch selector renders it for real
([pingdotgg/t3code#47260](https://github.com/pingdotgg/t3code/pull/47260)), while the fork's
pending-selection tests mock its modules, so those live in their own
`BranchToolbarBranchSelector.pendingBranch.browser.test.tsx`. Upstream now looks up a selected
branch missing from the loaded refs only when **Start from remote** needs to know whether it is
remote ([pingdotgg/t3code#49750](https://github.com/pingdotgg/t3code/pull/49750)). The fork
also looks it up under **Check out in worktree**, which clears a branch another worktree holds.
Upstream's base picker now tells the draft whether the picked ref is remote, so picking a
base keeps **Auto** balance ([pingdotgg/t3code#52424](https://github.com/pingdotgg/t3code/pull/52424));
the fork's guard against a disabled row reached by keyboard runs before it. Upstream now
carries a new worktree's base along when a draft moves to another machine, and falls back to
the destination's default branch when the base is missing there
([pingdotgg/t3code#52182](https://github.com/pingdotgg/t3code/pull/52182)). A branch to check out
is no base: web's `worktreeBase` and mobile's `newWorktreeBase` skip it, so a moved draft clears
it as before, rather than checking out the destination's default branch (web) or creating a new
branch from it (mobile).

Upstream lets the web client send a draft before it knows whether the folder is a Git
repository ([pingdotgg/t3code#54929](https://github.com/pingdotgg/t3code/pull/54929)).
Its MCP tool can also choose a default base
([pingdotgg/t3code#53649](https://github.com/pingdotgg/t3code/pull/53649)). Keep both
defaults for new branches. For `createBranch: false`, clients and agents must still
name the branch. A default could check out a branch the user never picked. The tool
now declares its own workspace schema, so it needs the flag there too.

Upstream waits for a missing base on first send
([#59486](https://github.com/pingdotgg/t3code/pull/59486)). Only do that for new
branches, including when balancing across machines. Checking out an existing
branch still requires a selection after a move.

Use upstream’s shared checkout branch resolver for detached HEADs
([#61224](https://github.com/pingdotgg/t3code/pull/61224)). A draft checking out an
existing branch still stays empty until the user picks one.

## Continue on the current branch from the command palette

**Implemented upstream.** Upstream deliberately made every generic new-thread entry point
ignore the viewed thread's branch and worktree (upstream #4411, see
[`chatThreadActions.ts`](../../apps/web/src/lib/chatThreadActions.ts)), and kept
**New thread on _branch_** only in the thread menu, so a keyboard-first user had no way to
continue where they were. The fork added that action to the command palette. Upstream now lists
the open thread's menu actions in the palette, **New thread on _branch_** included
([pingdotgg/t3code#40742](https://github.com/pingdotgg/t3code/pull/40742)), so the palette showed
it twice. The fork dropped its own palette row and its test at `6c62554d0` and keeps upstream's.
Upstream's sidebar right-click entry went when upstream trimmed that menu
([pingdotgg/t3code#53110](https://github.com/pingdotgg/t3code/pull/53110)); the chat header title
menu, the palette and a long-press on mobile still offer it.

Upstream limits stale worktree cleanup to the requested path and branch
([#63885](https://github.com/pingdotgg/t3code/pull/63885)). An existing-branch
launch knows only the local branch before checkout. Use upstream’s branch lookup
alone so a missing worktree on another drive keeps its registration.

Upstream can prepare a new worktree while the user types
([#56559](https://github.com/pingdotgg/t3code/pull/56559)). Skip that request
when checking out an existing branch. Only a new branch uses the selected ref
as a starting point for a speculative checkout.

Drop **Check out in worktree** when upstream can start a worktree thread on an
existing local or remote branch.
