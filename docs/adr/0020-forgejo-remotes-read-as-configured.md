# ADR 0020: Read Forgejo remotes as configured, and keep links off the clone host

- Status: accepted
- Date: 2026-10-17
- Compared with upstream: `pingdotgg/t3code` at `0d349bda35` (2026-12-17)

A checkout can set its remote to the Forgejo web URL and let git push over SSH
through `url.<base>.insteadOf`, for example `https://forge.example/` rewritten to
`ssh://git@forge.tailnet.example/`. `git remote` reports the rewritten SSH URL,
whose host names no `fj` login. `fj` resolves its host from the configured URL,
so `fj whoami` in that checkout names the web instance. T3 read the rewritten
URL, so whether it recognized the repository depended on the advertised-clone
fallback from [ADR 0001](0001-forgejo-discovery-extensions.md). An agent reading
the same remote linked the PR on the SSH host, a host with no Forgejo instance,
so the link opened the wrong address and the watcher never found the PR.

The [Forgejo CLI boundary](../../packages/source-control-forgejo/src/server/ForgejoCli.ts)
reads `remote.<name>.url` with `git config` and prefers it whenever it is an
HTTP URL. Provider-context refinement, discovery, and repository resolution all
use it before matching logins, as `fj` does. A configured shorthand such as
`forge:owner/repo` means nothing until git rewrites it, so in that case the
reported URL still decides. The repository identity's locator keeps the reported
URL: it is what `git remote` and agents see, and
[ADR 0002](0002-forgejo-repository-identity.md) already roots the identity on
the resolved web instance.

The lookup also runs before identifying other self-hosted forges. Upstream's pull
request test harness treats an unconfigured remote as having no rewrite so the
same discovery path still covers GitHub Enterprise.

Because the answer now depends on the checkout's configuration, the
[provider registry](../../apps/server/src/sourceControl/SourceControlProviderRegistry.ts)
adds the configured URL's server to its unknown-remote cache key. Otherwise a
checkout cloned straight from the SSH alias would cache "unknown" for that host
and hide the instance from an `insteadOf` checkout until the verdict expires, now an hour,
or a forge CLI's discovery result changes
([pingdotgg/t3code#40053](https://github.com/pingdotgg/t3code/pull/40053)). The key
still drops owner/repo, so one verdict per server remains upstream's design.
Upstream moved the registry into a shared `makeRegistry` that loads forge drivers on first
use ([pingdotgg/t3code#50226](https://github.com/pingdotgg/t3code/pull/50226)); the
configured-URL read and key moved with it, ahead of upstream's lazy discovery specs.

The MCP `link_pull_request` and `watch_pull_request` tools also move a link off
the clone host. When a URL names the project's repository on the host of its
SSH remote, and that host differs from the project's change-request host, the
[target resolver](../../apps/server/src/pullRequest/pullRequestTarget.ts) links the
same number on the project's host instead. Links to any other repository on that
host are kept as given. Upstream's `link_pull_requests`
([pingdotgg/t3code#27994](https://github.com/pingdotgg/t3code/pull/27994)) resolves its
URLs without a project; the fork passes the thread's project so each URL gets the same
mapping. Upstream moved that resolver out of the MCP handlers so its PR watch service can
share it ([pingdotgg/t3code#33389](https://github.com/pingdotgg/t3code/pull/33389)); the
mapping moved with it, and the service passes the thread's project too. Upstream's resolver
now also accepts a URL on a host with no known forge when the tool passes `repository` and
`number` ([pingdotgg/t3code#49683](https://github.com/pingdotgg/t3code/pull/49683)); the
clone-host mapping applies only to URLs a forge parses, so the two do not meet.

Upstream rewrote the registry's tests around fake drivers
([pingdotgg/t3code#24000](https://github.com/pingdotgg/t3code/pull/24000)). The fork's
configured-remote tests moved onto them, and upstream's tests that count every process
the registry runs skip the fork's `git config` read. Fake forge CLI runners that read every
call as an API request answer that read with no configured URL. Upstream's Forgejo issue tracker
([pingdotgg/t3code#19261](https://github.com/pingdotgg/t3code/pull/19261)) calls the same CLI
boundary, so it reads the configured URL too. The clone-host mapping now asks
the source control registry to recognize the remote and name the project's repository.

Upstream skips unavailable forge CLIs during discovery
([pingdotgg/t3code#54660](https://github.com/pingdotgg/t3code/pull/54660)). Keep that
check before each login lookup and use the configured HTTP remote for the CLIs it finds.
Tests for rewritten remotes and advertised SSH URLs supply their own `fj` lookup so
they exercise login matching even on runners without Forgejo CLI.

When updating from upstream, keep the configured-URL read ahead of login
matching, the configured server in the registry's cache key, and the clone-host
mapping in the MCP target resolution. Remove either
one if upstream resolves `insteadOf` remotes, or SSH clone hosts in agent links,
itself.
