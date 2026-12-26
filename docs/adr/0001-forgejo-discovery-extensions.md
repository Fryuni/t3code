# ADR 0001: Discover Forgejo SSH remotes from advertised clone URLs

- Status: accepted · [#26](https://github.com/Fryuni/t3code/issues/26)

An authenticated Forgejo instance can advertise an SSH alias absent from its
`fj` login. After configured-remote and ordinary login matching fail, ask `fj`
instances for the repository. Accept only a unique match on the advertised SSH
authority (including port) and repository path. Owner/name alone can match on
several servers.

Keep this bounded, briefly cached fallback in [ForgejoCli](../../packages/source-control-forgejo/src/server/ForgejoCli.ts),
not in the registry or Gitea's `gt` path. Accept upstream's per-server discovery
cache: a repository inaccessible to all logins can delay discovery of others on
the same server. Retire the fallback when upstream recognizes unconfigured SSH
aliases without guessing. See [ADR 0020](0020-forgejo-remotes-read-as-configured.md)
for Git rewrites and [ADR 0002](0002-forgejo-repository-identity.md) for identity.
