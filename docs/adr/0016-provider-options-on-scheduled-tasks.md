# ADR 0016: Set provider options on scheduled tasks

Upstream’s editors already save full model selections. The fork lets agents do the same: `schedule_task` accepts delegation’s `target` on create and update, and summaries report the stored provider, model and options. A thread-bound run still uses the thread’s current selection.

Without a target, inherit the caller’s selection or effective project default on create and keep the saved selection on update. Do not validate that path against live providers: an offline provider must not block an unrelated edit.

For explicit targets, share delegation’s resolver with the task’s project, caller’s runtime limits and inherited selection, without a workspace. A client without a default can name a provider. Merge options only for the same instance and model, discard stale options and allow `[]` to clear them. Otherwise use upstream’s model preferences and saved options. Preserve the agent-mode restriction.

Upstream `f259406210` skips hidden defaults using the cached provider list and reuses the saved selection for accepted thread creation retries. Keep these paths. Only explicit schedule targets need live provider validation. Drop the fork extension when upstream supports equivalent schedule overrides and readback.

Upstream `0d192b7397` prevents a new agent task from silently opting into Fast.
Keep that rule for project defaults and explicit targets without losing an
inherited thread's selection or requiring a project default to name a provider.

Use upstream's first listed model when a project has no default
(`5183ba4378`) and driver recheck for stale providers (`33f76c44bb`).
An explicit target can still work without an inherited selection.
