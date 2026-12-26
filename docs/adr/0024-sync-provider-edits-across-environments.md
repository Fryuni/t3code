# ADR 0024: Scope provider edits and model refreshes

Web and desktop **All environments** shows the primary environment. Ordinary edits also apply to connected environments with the same instance id and driver; default slots count even without a saved entry. This is a bulk edit, not replication. Report denied or failed writes and never replay offline edits.

Keep the sync planner and pending-write tracking in `client-runtime`. Use upstream’s serialized editor and rebase changed fields onto each target’s latest instance, including pending writes until the settings stream catches up. Preserve machine-specific paths, unrelated config and variables, variable order and unchanged secrets. Copy changed secret references by name, not resolved values. Reset a disabled instance’s text generation selection where permitted. The source save alone controls the editor’s draft.

Project overrides, setup (including sign-in keys and CLI selection), creation, reset and removal stay local. So does **Refresh models**: the Models header requests `refreshModels: true` for the open instance instead of probing every provider. Disable it while disabled or refreshing and report failures.

On merge, use upstream’s editor and settings primitives. Retire bulk edits and per-instance model refresh independently when upstream provides each behavior.
