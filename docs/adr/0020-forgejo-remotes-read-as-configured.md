# ADR 0020: Resolve Git rewrites before Forgejo login matching

- Status: accepted

`git remote` applies `insteadOf`, so an HTTP remote can appear to be an SSH
alias unknown to `fj`. Prefer the first configured HTTP(S) fetch URL for discovery
and repository resolution, as `fj` does. For shorthand, keep Git's expanded URL.
Keep the reported locator and include the configured server in the registry's
unknown-remote cache key: different instances may share an SSH alias. Use
[advertised clone matching](0001-forgejo-discovery-extensions.md) only as fallback.

Agents also see the expanded URL. For link, batch-link and watch, map a parsed
PR URL on the project's SSH clone host to its [web instance](0002-forgejo-repository-identity.md)
only when the clone repository matches. Leave other repositories alone. Use the
project's full web URL for its own PRs and only its origin for other repositories
on that instance.

On merge, retire configured-remote discovery and agent URL correction independently
when upstream handles each. Keep upstream's CLI availability checks and lazy discovery.
