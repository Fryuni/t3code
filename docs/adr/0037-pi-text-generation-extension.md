# ADR 0037: Allow one trusted Pi model extension for text generation

- Status: accepted
- Date: 2026-12-14
- Compared with upstream: `pingdotgg/t3code` at `b5005f643a` (2026-12-21)

Pi can get its entire model catalog from an extension. Upstream's `--no-extensions` probe then finds no models and hides Pi from text generation even though threads work. Removing the filter would only move the failure to generation, and enabling automatic discovery would run unrelated extension code without approval.

A Pi instance can opt in to one trusted extension file on the server. Pi honors an explicit `--extension` even with discovery disabled. The probe and generation share the same restrictions: keep tools off, strip thread extension arguments, resolve the path against a stable server location, and check that it is a file before each launch. Pi accepts directories too, which could load a whole package. Clearing the setting restores upstream behavior.

For this opt-in probe, `--list-models` loads provider registrations without starting a second RPC session or running session hooks. Pi prints a table, not JSON. Match its provider and model columns against the normal RPC inventory; an unreadable listing must not make unrelated thread extensions eligible.

The path selects executable code, so a managed runtime ceiling must lock it like launch arguments. Until discovery confirms the restricted inventory, an opted-in instance can serve threads but not background tasks. If a provider or model explicitly rules out text generation and no fallback qualifies, the dispatcher must reject the saved selection rather than launch it as a last resort. Generation must fail on an interactive dialog, even before the first RPC reply: Pi can wait for input before reading stdin, and background tasks cannot grant approval.

When syncing upstream, preserve the shared restricted launch and explicit opt-in. Prefer upstream's implementation if it supports the same isolation, or replace this with a provider-only loading mode if Pi offers one.
