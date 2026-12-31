# ADR 0037: Allow one trusted Pi model extension for text generation

Upstream `41d71e9a92` disables extensions for background tasks, excluding extension-only catalogs. Allow one explicitly configured server file per Pi instance, subject to the managed runtime ceiling. [Discovery and generation](../../packages/provider-pi/src/server/mcpInjection.ts) must validate the file on every launch, strip thread extension arguments and disable automatic discovery and tools. Clearing the setting restores upstream behavior.

Probe registrations with `--list-models` to avoid starting session hooks. Match provider/model pairs against RPC discovery and fail closed until the restricted inventory is confirmed. Reject interactive dialogs even before the first RPC reply. Never dispatch an explicitly unsupported selection if no fallback qualifies.

Replace this opt-in only with upstream support offering the same isolation or a Pi provider-only loading mode.

Upstream `77cc786318` tracks models available without extensions for compaction.
Keep that cache separate from the trusted extension inventory. A successful
probe with an extension cannot establish that its models load without it.
