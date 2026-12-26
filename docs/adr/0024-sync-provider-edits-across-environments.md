# ADR 0024: Apply provider edits to all environments

- Status: accepted
- Date: 2026-10-24
- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

Most server settings can be edited once for **All environments**, but
**Settings → Providers** always showed one environment. Users who run the same
providers on several machines had to repeat every custom model and provider
change on each one.

Providers now joins the All environments scope when no project is selected. The
page shows the primary environment, and an edit to a provider instance is also
sent to every other connected environment that has that instance id with the
same driver; a driver's default slot counts as present everywhere.
[`planProviderInstanceSync`](../../apps/web/src/components/settings/SettingsPanels.logic.ts)
copies only the fields the edit changed, one level into the driver `config`
and by name in the `environment` variable list, onto each environment's own
copy. An omitted `config` clears only the fields the source had. Copying the whole instance would overwrite
machine-specific binary paths and send redaction markers for secrets the target
never saved. Disabling the instance a target uses for text generation resets
that target's text generation model, as the source write does.

Upstream later let an environment variable name a secret provider instead of
holding a value
([pingdotgg/t3code#27115](https://github.com/pingdotgg/t3code/pull/27115)). A
changed variable is copied as that reference, which only resolves on a target
with a secret provider of the same id; elsewhere the instance reports that it
cannot read the variable, and a server without reference support stores it
empty.

This stays a bulk edit, as the rest of All environments is: offline
environments keep their values and nothing is stored to replay later. Adding,
deleting, resetting and setup flows stay on the shown environment because they
install binaries, sign in accounts, or remove machine state. Upstream's
**Text generators** section on the same page
([pingdotgg/t3code#33147](https://github.com/pingdotgg/t3code/pull/33147)) saves to the
shown environment too, like usage sources, because generators are not provider
instances. A project scope
still picks one environment, because project provider overrides are stored per
environment. Upstream shares the provider editor’s save and reset logic with mobile
([#62888](https://github.com/pingdotgg/t3code/pull/62888)). Keep those operations.
The web layers menu can copy individual settings
([#63539](https://github.com/pingdotgg/t3code/pull/63539)), but provider instance
edits still need the field-level merge. Only ordinary edits in the web and
desktop All environments scope trigger that merge. Setup stays local.

Upstream's `updateInstance` now returns the source write's result, so the instance card keeps a
custom model draft until it saves
([pingdotgg/t3code#35176](https://github.com/pingdotgg/t3code/pull/35176)). An earlier sync left
the fork's sync call after that `return`, where it never ran; the handler now starts the sync
and returns the source write's result, so the card's draft follows only the shown environment.

Upstream serializes edits in the provider detail view and rebases them on the
last saved instance ([#65586](https://github.com/pingdotgg/t3code/pull/65586)).
Compare that instance with the rebased edit before copying fields. Switching
Codex to an existing CLI and changing or clearing a sign-in key use the same
save queue. Mark those writes as setup so they stay on the selected machine.
Ordinary environment variable edits still sync by name.

When updating from upstream, preserve the field-level copy and the same id and
driver rule. Remove this if upstream adds its own cross-environment provider
sync.
