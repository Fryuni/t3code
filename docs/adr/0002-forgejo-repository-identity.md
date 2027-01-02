# ADR 0002: Identify Forgejo repositories by their web instance

- Status: accepted · [#27](https://github.com/Fryuni/t3code/issues/27)

An SSH clone address need not identify the web server. A proxy can also serve
unrelated instances at `/Forge`, `/forge`, and `/Forge/other`. Joining them can
route a PR action or credentials to the wrong instance.

Use the serving login's web authority **including port**, exact mount, and
canonical owner/name for repository identity. Keep the scheme in `webUrl` for
links, not in the key. Retain the Git locator. Require the exact known instance
for PR and commit links and cross-repository reads; a path prefix is not enough.
An SSH hostname alone cannot establish the web port or mount.

Use the [registry](../../packages/source-control-core/src/shared/definition.ts) for
provider aliases. For unclaimed keys or unknown providers, [fold only owner/name](../../packages/shared/src/sourceControl.ts),
including percent-encoding normalization. Preserve the mount as written. A matching
PR URL can recover mount case lost in old records; a URL-less key cannot. Expose
canonical visible links for unlink and sync commands, retaining array identity
when unchanged. This decision does not change issue keys.

Upstream `99f285c671` now builds PR keys directly from the parsed link and
uses the project's forge to resolve aliases. Upstream `c1aa085750` also keeps
the port when linking a PR by URL or number, and `54f9601469` preserves the
Forgejo server path in copied prompt links. Use those implementations and
their tests. Keep the instance checks for operations that select credentials.

On merge, keep upstream's host-aware links, project URL generation, credential
scope and registry rules. Check that project selection, list grouping, caches,
stack dismissals, agent targets and sync distinguish ports and mounts. Drop the
fork overrides when upstream preserves those distinctions end to end.

Use upstream's self-hosted prompt link discovery (`6bbdef9362`). Match
repository and PR links against the full web authority for new keys and
keep the remote check for older keys without a port. Fold only owner and
name on Forgejo so two mounts differing by case open different projects.
