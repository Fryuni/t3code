# ADR 0040: Prefer a separate text generation fallback on quota exhaustion

Background tasks can share a thread's quota but need a different cost or account choice. Only when the effective project text generation model is exhausted, try the environment's saved fallback and options for this request. Leave the primary and unrelated task-specific selections untouched. Keep the preference independently resettable and allow administrators to lock it to automatic selection.

The [dispatcher](../../apps/server/src/textGeneration/TextGeneration.ts) must check project access, readiness, support and quota against the model it will send. Honor exact custom slugs before aliases and Codex families. Reject missing models from complete inventories, but retain cached models after failed discovery and only missing presets after a preset-only failure. Enabled dedicated generators lack usage snapshots; review guides still require checkout investigation.

Keep upstream `41d71e9a92` automatic selection when no preference qualifies. Drop the fork setting when upstream supports an independent background fallback.
