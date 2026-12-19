# ADR 0043: Read GitHub artifacts with the pull request's account

- Status: accepted
- Date: 2026-12-19
- Compared with upstream: `pingdotgg/t3code` at `cea5e0fc0d` (2026-12-19)

An owner or repository rule can select a different GitHub login from the
host default. Using the default for artifacts can make a private pull request
appear to have no artifacts even when its details load correctly.

Use upstream's repository account selection for artifact reads too. Drop the
fork change when upstream applies that selection to the artifact request.
