# ADR 0007: Show model slug qualifiers in picker labels

- Status: accepted
- Date: 2026-10-04
- Tracking: [Fryuni/t3code#17](https://github.com/Fryuni/t3code/pull/17)
- Compared with upstream: `pingdotgg/t3code` at `bba2261476` (2026-12-24)

Upstream's model pickers show a model's display name, with a secondary label
naming the provider instance and, when the provider reports one, its
`subProvider`. Providers that route to several vendors, such as OpenCode,
report slugs like `bar`, `foo/bar`, and `openrouter/deepseek/bar`, and catalogs
can prefix a vendor with a dot, as in `azure.bar`. These models often share a
display name and carry no `subProvider`. Upstream now sets `subProvider` for Pi's
discovered models ([pingdotgg/t3code#16661](https://github.com/pingdotgg/t3code/pull/16661)),
which names only the first slug segment, so deeper routes still need the helper. Upstream renders those rows identically,
so the user cannot tell which route a selection dispatches to.

The fork derives the secondary label from the slug in one
[shared helper](../../packages/shared/src/model.ts) (`getModelProviderLabel`).
It adds slash qualifiers that `subProvider` does not already name, and adds a dot
prefix only when the remainder after that prefix matches the model's display name
or short name, or when it is the known `openai.` Codex prefix. Version dots such
as `gpt-5.6` therefore never read as a provider. The web picker row and mobile model
options use the helper, and searches match the slug it comes from, so a qualifier the
user can see is also one they can search for.

Upstream later set `subProvider` for OpenCode Zen and Go models
([pingdotgg/t3code#17424](https://github.com/pingdotgg/t3code/pull/17424)). Its combined
model and effort control ([pingdotgg/t3code#28057](https://github.com/pingdotgg/t3code/pull/28057))
names the provider with the row's logo, shows only `subProvider` as the secondary text, and
removed `getProviderRowLabel`. The web row shows this helper's label there instead. Upstream's
spoken short names ([pingdotgg/t3code#24205](https://github.com/pingdotgg/t3code/pull/24205))
shorten the display name but leave the secondary label alone, so mobile options carry
both.

Upstream's `@` model mentions ([pingdotgg/t3code#31207](https://github.com/pingdotgg/t3code/pull/31207))
list models outside the picker. The web mention row describes a model with this helper's
label.

**Implemented upstream for search.** Upstream's picker search now matches a model's ID
([pingdotgg/t3code#42041](https://github.com/pingdotgg/t3code/pull/42041)), and every qualifier
this helper shows comes from the slug, so the fork dropped its label field from `modelSearch.ts`
and keeps upstream's. Upstream's `@` mention filter now matches the slug too, on web, mobile and
mobile-nitro ([pingdotgg/t3code#54160](https://github.com/pingdotgg/t3code/pull/54160)), so
`@azure` finds `azure.bar` without the fork's copy of that change, which was dropped at
`6c62554d0`. The labels themselves stay a fork change.

Drop this divergence when upstream's pickers distinguish `bar` from `foo/bar`
without it.
