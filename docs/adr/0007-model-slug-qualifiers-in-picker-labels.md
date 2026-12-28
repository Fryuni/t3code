# ADR 0007: Distinguish model routes in picker labels

Models named `bar` can route through `bar`, `foo/bar` or `openrouter/deepseek/bar`. Keep [getModelProviderLabel](../../packages/shared/src/model.ts) shared by picker and mention rows: supplement `subProvider` with missing route segments, without repeating it. Treat a dot prefix as a route only for a known Codex prefix or a suffix matching the display or short name, not a version like `gpt-5.6`.

Upstream `f259406210` searches slugs and keeps provider and ID matches as users type past a space. Keep its search text independent of the displayed label. Drop the label helper when upstream also distinguishes nested routes and dotted vendors.
