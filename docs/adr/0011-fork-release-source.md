# ADR 0011: Fork builds release and update from their own repository

The fork publishes a Linux x64 server, not upstream's desktop, mobile, npm or
relay builds. A runtime download override alone does not survive installation or
control version selection. Bake `T3CODE_RELEASE_REPOSITORY` into the server and
advertise `releaseRepository`. Builds without the define keep upstream defaults.

**Keep the workflow and build define together on `main`.** A scheduled build
without it silently moves installations back to upstream on the next update.
Check the repository string in the final executable, allowing the minifier's
choice of quotes. The archive smoke test alone cannot detect this failure.

## Updates

- Use the fork's GitHub latest release for CLI, remote and background updates.
  The CLI accepts explicit versions from the fork but not `--channel`. Older
  clients ask for their own upstream version, so the server must resolve its
  own target and refuse a remote downgrade or reinstall. Clients should use
  the returned target, not assume their request was honored.
- Keep upstream's policy opt-out, mirror restrictions, staging, preflight,
  launcher and rollback checks. A mirror missing the fork version must fail,
  not switch tracks. Install and recovery instructions must use the fork's
  installer and release base. Leaving the fork requires a reinstall.
- Skip fork servers in upstream version offers and fleet track changes. A
  separate release source does not count as a refused update. Mobile checks
  the advertised repository. Desktop release links still point upstream.
- Keep upstream's refusal tracking (`194d7c77cc`) for staged releases. Apply it
  to the version the server resolved from its own repository.

## CI and upstream sync

Keep only the fork's Linux CI and server release workflows active. Leave
the status site deployment upstream. Keep the status and Nitro Vite test tasks
in the changed package list until upstream discovers them. Upstream jobs depend
on organization runners, credentials and stores. Keep upstream's
standalone scripts, composite actions and their tests unchanged where possible:
they don't schedule jobs. Omit tests that read absent workflow files. Declare
entry points in Knip where it can no longer discover them through workflows.

Preserve the required check names and GitHub-hosted runner limits. Split web
tests to bound Chromium memory, run slow file previews serially, and keep the
60-second CI ceiling for Test and Test Web. Adopt upstream's checks where they
apply. Drop the release override when upstream supports an equivalent persistent
release source or the fork stops publishing.

Upstream `f0a60e0f54` moved individual updates to the machine page. Pass the
advertised repository through that lookup on both mobile clients. Keep the
fork exclusion in the shared fleet planner before it looks up a version.
Include upstream's standalone Node release tests in the Linux test job.

GitHub-hosted Linux runners can lack the Cursor SDK's command sandbox.
Leave the sandbox choice unset in protocol fixtures that use a fake backend
and run no commands. Keep production policy and sandbox rejection coverage.
Drop the fixture adjustment when upstream runs those tests without requiring
host sandbox support.
