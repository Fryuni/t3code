# ADR 0011: Fork builds release and update from their own repository

- Status: accepted
- Date: 2026-10-04
- Tracking: [Fryuni/t3code#47](https://github.com/Fryuni/t3code/pull/47)
- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

**Operational rule.** This feature and any reset or sync onto upstream must land on
`main` in the same push, and
[`server-linux-release.yml`](../../.github/workflows/server-linux-release.yml) must
never publish from a tree without the release-repository define. The workflow runs on
a schedule from `main`. A build without the define follows upstream, and every fork
install that updates to it leaves the fork (see [Failure mode](#failure-mode)).

Upstream's `t3` knows one release source. [`cliRelease.ts`](../../packages/shared/src/cliRelease.ts)
hardcodes `pingdotgg/t3code` for the download base URL and the release index.
`T3CODE_RELEASE_BASE_URL` only redirects downloads at runtime: it does not change which
version is chosen, and it is read from each command's environment, so it is gone after
the first install. `t3 update` walks upstream's channel trains. Remote self-updates
install whatever version the client asks for, and clients always ask for their own
upstream version, both from the
**Update server** offer and from the protocol-mismatch updater in
[`outdatedHostUpdate.ts`](../../packages/client-runtime/src/connection/outdatedHostUpdate.ts).
A fork never publishes those versions, so a fork install either 404s on the fork's
release page or, without the base-URL override, quietly updates back onto upstream.
Upstream has no reason to support other release sources, and its release pipelines
(signing, npm, desktop, mobile, relay and Clerk config) cannot run here. Fork commits
`0d1a4859a` and `0168d4b3f` deleted `release.yml` and the test that read it, so
`server-linux-release.yml` is the fork's only release path. The fork keeps only
`ci.yml` and `server-linux-release.yml` in `.github/workflows`; upstream's other
workflows need its organization's runners, secrets, and stores, so syncs drop any
upstream adds, such as `mobile-android-apk.yml`, `agent-context-budget.yml`,
`mobile-fingerprint-label.yml`, `mobile-eas-preview-fork.yml`, `mobile-dev-client.yml`,
`pr-limits.yml`, `issue-vouch.yml`, `mobile-eas-preview-build.yml`,
`mobile-eas-production-build.yml`, `mobile-nitro-cd.yml`, and `thread-transfer-report.yml`, along with scripts only they use, such as
`.github/scripts/mirror-play-apk.cjs`, `asc-next-build-number.mjs`, `apps/mobile-nitro/scripts/ios-release-identity.ts`, `pr-limits.cjs`, `test-delta.cjs`,
`set-release-version.cjs`, `set-mobile-version.cjs`, and `workflow-credentials.test.cjs`, which
only checks upstream's release and preview workflows,
`mobile-preview-comment.cjs`, and `mobile-ios-preview-record.cjs`, and the composite actions only they use, such as
`drop-checkout-credentials`, `eas-local-build`, and `record-build-tag`
([pingdotgg/t3code#37755](https://github.com/pingdotgg/t3code/pull/37755)), and tests that read them, such as the
`build-desktop-artifact` check that the macOS preview packages its bundle as untrusted
([pingdotgg/t3code#36407](https://github.com/pingdotgg/t3code/pull/36407)). The exception is
`scripts/generate-release-notes.ts`
([pingdotgg/t3code#26893](https://github.com/pingdotgg/t3code/pull/26893)), which only
upstream's `release.yml` runs: it stays, because
[release.md](../operations/03_release.md) describes it; upstream deleted its test ([pingdotgg/t3code#49319](https://github.com/pingdotgg/t3code/pull/49319)), so [`knip.jsonc`](../../knip.jsonc) lists it as an entry. `ci.yml` itself keeps the fork's
layout for GitHub-hosted runners and the check names the `main` ruleset requires
(`Check`, `Test`, `Test Server 1` to `3`, `Rust`). Syncs port the upstream steps new
code needs, such as Chromium for the web browser tests or the Linear GraphQL and i18n
catalog checks, and the commit pins upstream gives the
actions both files use ([pingdotgg/t3code#33696](https://github.com/pingdotgg/t3code/pull/33696)),
but not Blacksmith runners
or upstream's per-change job gating, so its `ci-changes` action is dropped as well, nor
its Blacksmith apt mirror setup (`setup-apt-mirrors`), its two `Test Web` shard jobs
([pingdotgg/t3code#34554](https://github.com/pingdotgg/t3code/pull/34554)), its server
Vitest module cache, which is keyed to its `changes` job, or the steps that publish and
require the wire benchmark artifacts
([pingdotgg/t3code#48543](https://github.com/pingdotgg/t3code/pull/48543)) and the thread
transfer result that only `thread-transfer-report.yml` reads. The benchmark tests still run
and skip their reports when the path variables are unset. The fork builds neither the
macOS desktop app nor the native mobile apps, so `ci.yml` runs on Linux only: syncs drop
upstream's `Mobile Native Changes` and `Mobile Native Static Analysis` jobs and any other
macOS job. GitHub's `macos-26` runners left the lint queued until it was cancelled.
`vp run lint:mobile` stays available locally. Upstream now type checks inside `vpr check` and
dropped the root `typecheck` script ([pingdotgg/t3code#53461](https://github.com/pingdotgg/t3code/pull/53461)),
so the fork's `Check` job runs `vpr check` and no longer has a separate Typecheck step.
Upstream's shared task cache
([pingdotgg/t3code#24693](https://github.com/pingdotgg/t3code/pull/24693)) needs its
organization's token. `setup-ci-deps` keeps upstream's step, which only runs in
`pingdotgg/t3code`, and the fork's server shards keep `vp run --filter t3 test` rather
than upstream's cached `test:cached` runner
([pingdotgg/t3code#24966](https://github.com/pingdotgg/t3code/pull/24966)). Upstream's
file preview browser tests ([pingdotgg/t3code#21466](https://github.com/pingdotgg/t3code/pull/21466)
and its follow-ups) render about five times slower on GitHub's runners than on upstream's
8-core ones and time out, so `Test Web` runs the browser tests under
`src/components/files/` in a separate step, one file at a time. Their one-second
`vi.waitFor` waits failed with two files sharing the browser. The rest of the web suite
runs in parallel, as upstream's does, because one serial run of every browser file moved
the heading in upstream's expand-at-bottom timeline test
([pingdotgg/t3code#29166](https://github.com/pingdotgg/t3code/pull/29166)) 104 px, though
the test passes alone and in parallel. That parallel run is split into two steps with
`--shard`, as upstream's two jobs are, because one Chromium for all of its files closed
its page near the end, apparently out of memory, in two of three runs at upstream `bb0d718b3`.
Every step uses a 60-second test timeout, and so does the `Test` job, whose four parallel
package suites pushed upstream's megabyte approval-text test
([pingdotgg/t3code#43049](https://github.com/pingdotgg/t3code/pull/43049)) past client-runtime's
default 5 seconds on two runs in a row. Browser test files in one run share
`localStorage`, so the fork's single run exposed upstream's checkout-removal test
([pingdotgg/t3code#36276](https://github.com/pingdotgg/t3code/pull/36276)) leaving its draft
behind for the sidebar's draft-numbering tests
([pingdotgg/t3code#39968](https://github.com/pingdotgg/t3code/pull/39968)) to count; the fork's
copy restores the draft store when it ends.
[Testing](../internals/15_testing.md) notes the raised CI ceiling next to its timeout rule, which
otherwise stays upstream's; upstream moved those rules there out of `AGENTS.md`
([pingdotgg/t3code#41330](https://github.com/pingdotgg/t3code/pull/41330)). Upstream's build job
now also builds the CLI single executable
([pingdotgg/t3code#41326](https://github.com/pingdotgg/t3code/pull/41326)); the fork has no build
job, and its release workflow already builds that executable.
The fork runs upstream's startup chunk budget check
([pingdotgg/t3code#54937](https://github.com/pingdotgg/t3code/pull/54937)) against the
build that Test Web already boots. It needs no separate Build job.
The `ci-changes.cjs` script stays, because upstream's `vp run check:changed`
([pingdotgg/t3code#22767](https://github.com/pingdotgg/t3code/pull/22767)) reads the same
mapping locally. Knip found some kept scripts only through the deleted workflows, so
[`knip.jsonc`](../../knip.jsonc) lists `smoke-cli-archive.ts`, which the fork's release
workflow runs, and `resolve-nightly-release.ts`, which `release-smoke.ts` runs by path, as
entries. Upstream's web build links desktop update releases to
`T3CODE_DESKTOP_UPDATE_REPOSITORY`, falling back to `GITHUB_REPOSITORY`
([pingdotgg/t3code#21210](https://github.com/pingdotgg/t3code/pull/21210)). The fork
publishes no desktop builds, so both workflows pin it to `pingdotgg/t3code`; otherwise
the fork's builds would link to desktop releases that do not exist, and upstream's
tests for those links fail in the fork's CI. Upstream now builds single executables with
the exact `engines.node` from `package.json` and fails a native build on any other Node
([pingdotgg/t3code#23165](https://github.com/pingdotgg/t3code/pull/23165)), so the
release workflow no longer pins its own `VP_NODE_VERSION`; Setup Vite+ installs that
version. Linux CLI archives now carry `libatomic.so.1` and point the executable's
RUNPATH at it with `patchelf`
([pingdotgg/t3code#26912](https://github.com/pingdotgg/t3code/pull/26912),
[pingdotgg/t3code#26932](https://github.com/pingdotgg/t3code/pull/26932)). GitHub's
`ubuntu-24.04` image ships `libatomic1` and `patchelf`, so the release workflow needs no
install step; upstream's `release-desktop.yml` adds one for its own runners.

Upstream split publishing and version selection into scripts and added
a test reporting action for outside contributors. The fork uses its own
release and CI workflows, so omit those helpers and their tests. Keep the
shared dependency installer and change detection used by local checks.

## Decision

The fork bakes its own `owner/repo` into the server bundle at build time. The workflow
sets `T3CODE_RELEASE_REPOSITORY`, [`apps/server/vite.config.ts`](../../apps/server/vite.config.ts)
turns it into the `__T3CODE_BUILD_RELEASE_REPOSITORY__` define, and `cliRelease.ts`
exposes it as `CLI_RELEASE_FORK_REPOSITORY`. A `typeof` guard leaves it `undefined`
in the web, mobile, and desktop bundles, which have no define. In a fork build:

- Every download (pinned runtimes, `t3 service install`, self-updates) comes from the
  fork's GitHub releases.
- The whole update policy is the fork's GitHub `releases/latest`, which excludes
  drafts and prereleases, read by
  [`latestRelease.ts`](../../apps/server/src/cloud/latestRelease.ts). `t3 update`
  moves to it and rejects `--channel`. An explicit `t3 update <version>` is still
  honored, but only fork versions can be downloaded. Upstream's `--github-token`
  ([pingdotgg/t3code#45692](https://github.com/pingdotgg/t3code/pull/45692)) reaches its
  channel walk through `resolveUpdateTarget`; fork builds use the token only to download.
- Remote self-updates ([`selfUpdate.ts`](../../apps/server/src/cloud/selfUpdate.ts))
  ignore the client's requested version and move to the fork's latest release. They
  skip upstream's Stable/Nightly crossing check
  ([pingdotgg/t3code#26288](https://github.com/pingdotgg/t3code/pull/26288)), because
  that release is always on the fork's own track. For the same reason, a managed policy
  that allows only stable releases
  ([pingdotgg/t3code#27197](https://github.com/pingdotgg/t3code/pull/27197)) does not
  judge the requested version's channel; a policy that turns updates off still refuses.
  A policy's update mirror ([pingdotgg/t3code#29911](https://github.com/pingdotgg/t3code/pull/29911))
  picks the version only in builds without the define. A fork build still targets its own
  latest release and downloads it from the mirror, which serves upstream's releases, so
  both update paths fail with "_Org_'s update mirror has no t3@_version_" rather than
  leave the fork.
  Upstream now downloads updates before restart
  ([#55829](https://github.com/pingdotgg/t3code/pull/55829)). Keep its staging and
  runtime lock. The background check must follow the same repository as a manual
  update, even when the upstream channel has a newer release.

- The server advertises the source as the optional descriptor field
  `releaseRepository` ([`environment.ts`](../../packages/contracts/src/environment.ts)).
  Fork-aware clients stop offering upstream versions: the web's
  `resolveServerConfigVersionMismatch` ([`versionSkew.ts`](../../apps/web/src/versionSkew.ts))
  reports no mismatch, upstream's sidebar "update everything" run and its fleet track
  switch ([`updateEverything.logic.ts`](../../apps/web/src/components/sidebar/updateEverything.logic.ts))
  never target such servers and list them in their confirmation as skipped because
  they update from their own releases, and mobile's **Check for updates** reads the
  fork's latest release. Upstream moved that check to the public release pages to stay
  clear of the anonymous API quota
  ([pingdotgg/t3code#17900](https://github.com/pingdotgg/t3code/pull/17900)), so the
  fork reads `https://github.com/<repo>/releases/latest` the same way. Upstream's mobile
  update offer for outdated servers
  ([pingdotgg/t3code#21402](https://github.com/pingdotgg/t3code/pull/21402)) passes the
  descriptor's `releaseRepository` to that check too. Upstream moved both checks into one
  `environmentReleaseCheckAtom` ([pingdotgg/t3code#25895](https://github.com/pingdotgg/t3code/pull/25895));
  its reader returns the server's version and `releaseRepository` together.
- When a new release needs a newer service launcher, upstream's preflight tells the user
  to reinstall that exact version
  ([pingdotgg/t3code#23541](https://github.com/pingdotgg/t3code/pull/23541)). The command
  comes from `cliInstallCommand`, which in a fork build runs the fork's `install.sh` with
  `T3CODE_RELEASE_BASE_URL` set to the fork's releases, as
  [Install the Fryuni fork](../user/install.md#install-the-fryuni-fork) does. Upstream's
  `t3.codes/install.sh` cannot download a fork version. Upstream's `t3 install`
  ([pingdotgg/t3code#33150](https://github.com/pingdotgg/t3code/pull/33150)) only links the
  running runtime, but outside the runtime layout it points at that installer, so a fork
  build names `cliInstallCommand` there too. Its npx offer runs only from upstream's npm
  package, and the desktop's fresh-install `t3`
  ([pingdotgg/t3code#33153](https://github.com/pingdotgg/t3code/pull/33153)) is upstream's.

Builds without the define, including every build from source, behave exactly like
upstream. The workflow publishes a linux-x64 build every four hours when `main` has
moved, versioned `<apps/server version core>-fork.<YYYYMMDD>.<run>`.

Rejected alternatives:

- Runtime configuration (an environment variable or setting). The binary has to know
  where it came from so that `t3 service install`, launcher restarts, and remote
  updates agree. A setting can drift from the installed bits and is lost by any
  install that forgets it.
- Fork channels or trains. One linear train needs no channel walk, and GitHub's latest
  release is the simplest policy. `--channel` is refused rather than silently ignored.

Keep upstream’s preflight refusal for migrations that would outlast the launcher’s
deadline ([#59972](https://github.com/pingdotgg/t3code/pull/59972)). Background staging
remembers a refusal against the version resolved from the fork’s own releases.

Keep upstream’s uptime check before background downloads
([#62756](https://github.com/pingdotgg/t3code/pull/62756)) and its launcher
rollback safety check ([#60715](https://github.com/pingdotgg/t3code/pull/60715)).
Both apply to fork builds too. The upstream Windows audio signing workflow needs
release credentials and stays out of the Linux fork.

## Ignoring the requested version

Re-targeting `server.updateServer` is a deliberate reinterpretation of the contract.
Clients already adopt the result's `targetVersion` and correlate the launcher's update
ID ([client acknowledgement](../internals/07_server-updates.md#client-acknowledgement)),
so the result and the reconnect check are right. The exception is a socket that drops
after progress but before the result: clients then assume their requested version
([pingdotgg/t3code#23532](https://github.com/pingdotgg/t3code/pull/23532)), so the
update lands but the client reports that it could not confirm the resume. Progress
labels show no version. The
client's "server is behind" check no longer bounds the
target, so the server refuses a release that is not newer than the one it runs, with
"This server already runs the latest release, _version_." That is also what a user
sees after clicking an upstream offer while the fork is current. `t3 update` keeps its
own downgrade check and `--allow-downgrade`.

## Known caveats

- **Version scheme.** The core comes from `apps/server/package.json`, `0.1.16` at
  upstream `4c852816e`, so builds are `0.1.16-fork.*`. A `-fork.` suffix is a semver
  prerelease. These builds sort above earlier fork releases with a lower core but below
  upstream's stable `0.1.16`, while upstream labels newer code `0.1.17-nightly.*`. `cliReleaseChannelOf`
  classifies them as stable. The server-side re-target makes the order harmless for
  fork installs, so the scheme stays. The cost is that anything resolving upstream
  stable from a fork build, such as a lost define, would leave the fork for an
  upstream stable release that can be older than the fork's code. Since upstream's
  track switch, upstream clients on Nightly also show fork servers a "switch tracks"
  note instead of an update button and count them as still on Stable; a switch
  request reaches the re-target like any update.
- **Protocol.** Upstream's stable `0.1.0` speaks orchestration protocol 2, so its
  clients and the store apps connect to fork servers and reach the re-target. Older
  protocol 1 clients still cannot connect: the server answers their `/ws` upgrade
  with 426.
- **Client pieces.** The `releaseRepository` checks run only in fork-built clients,
  which in practice means the web UI the fork server serves. app.t3.codes, the upstream
  desktop app, and the mobile apps run upstream code and keep offering upstream
  versions, and the server re-target handles them. A fork-served web connected to an
  upstream server still offers its own `-fork` version, which that server cannot
  download. This is accepted.
- **Relay.** The upstream T3 Connect relay re-decodes the descriptor and drops the
  unknown `releaseRepository` key. That is harmless: clients read
  `serverConfig.environment` over the WebSocket, and fork builds bake no relay config.

## The existing V1 release

`v0.0.44-fork.20261004.1` was published as Latest at 2026-10-04T10:41Z from pre-reset
`main` (`25402caf7`: V1, orchestration protocol 1, with the define). Scheduled runs
skip while `main` is unchanged. Installs of it follow the fork's `releases/latest`, so
the first post-reset release crosses the V1 to V2 storage migration. A remote
self-update crosses through the launcher's trial and SQLite snapshot rollback
([server updates](../internals/07_server-updates.md)). `t3 update`, including the
recommended cron job, has no trial: it writes the new active version and restarts the
service onto it, so a failed first V2 start stays on the new version, with nothing to
roll back, until someone runs `t3 update 0.0.44-fork.20261004.1 --allow-downgrade`. V1 data survives either way,
because V2 imports `state.sqlite` read-only into a separate `statev2.sqlite`.
Until that release exists, a V2 client's protocol-mismatch update of such a server
fails at once with "already runs the latest release". If the reset reached `main`
without this feature, the next release would follow upstream. Its updates could leave
the fork, or move it to upstream's V1 stable `0.0.45`, which runs on the stale
pre-V2 `state.sqlite` and hides every thread from the V2 era.

## Failure mode

Losing the define is silent. A tree without it still builds, passes the archive smoke
test, and publishes. The reset produced such a tree: it dropped every file of #47
except the workflow. After building the executable, the workflow therefore requires
the binary `apps/server/dist-exe/t3` to contain the exact repository name as a JavaScript
string. Keep the check tolerant of single quotes, double quotes, and backticks. Upstream's
[server minification](https://github.com/pingdotgg/t3code/pull/50119) switched the
delimiter to backticks and blocked releases while the check required double quotes.
Upstream split the executable into a small bootstrap, `dist-exe/bin.mjs`, and the CLI
bundle the binary embeds as a raw asset
([pingdotgg/t3code#29284](https://github.com/pingdotgg/t3code/pull/29284)), so only the
binary holds the define. Without the define the repository name appears nowhere in it.

## Scope

Fork releases are linux-x64 only, with no macOS, Windows, desktop, npm, or mobile
builds. They bake in no T3 Connect relay or Clerk public config, because the workflow
sets none of `T3CODE_RELAY_URL` or `T3CODE_CLERK_*`. The desktop SSH runner
([`packages/ssh/src/tunnel.ts`](../../packages/ssh/src/tunnel.ts), around line 799)
ships only in the desktop bundle, which has no define, so it keeps installing upstream
runtimes on SSH hosts.

Leaving the fork means reinstalling with the upstream installer. An explicit
`t3 update <upstream version>` on a fork build downloads from the fork and 404s.
Choose upstream's nightly channel (`T3CODE_CHANNEL=nightly`), which builds the
upstream `main` the fork follows, so the server does not move to older code, then
run `t3 service install`;
[Install the Fryuni fork](../user/install.md#install-the-fryuni-fork) tells users so.

Drop this when the fork stops publishing its own builds, or when upstream supports a
configurable release repository.
