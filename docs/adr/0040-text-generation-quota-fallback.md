# ADR 0040: Choose a fallback for text generation when quota runs out

- Status: accepted
- Date: 2026-12-14
- Compared with upstream: `pingdotgg/t3code` at `6bd2189cd3` (2026-12-19)

A small text generation model can share the new-thread model's quota. The thread fallback does not select a model for background tasks, and automatic selection can miss the user's second subscription or pick a more expensive model.

Keep a separate preference per environment. When a provider reports an exhausted window for the effective text generation model, prefer the saved instance, model and options for that request. Tasks using a different dedicated model retain their existing behavior. Only the scoped reset clears this environment preference. Restoring device defaults must leave other machines’ choices intact. Automatic and mixed selections have no checked model.

Upstream now checks that the current managed policy fixture covers every manageable setting. Keep the fallback in that fixture with a locked null value so administrators can enforce automatic selection. Leave released fixtures unchanged.

Check project permissions, provider readiness, model support and quota before switching. A complete inventory can rule out a removed model or preset. When only the OhMyPi preset lookup fails, retain missing presets for a fresh lookup at dispatch. The successful RPC listing still rules out ordinary models from disconnected accounts. If RPC discovery fails and authentication is unknown, keep the full cached inventory. Resolve aliases and Codex model families before checking quota and dispatch that same slug with the saved options. Exact custom slugs take precedence over aliases. Review guides still require an agent that can read the checkout.

Keep automatic selection when the preference is absent or fails the checks above. Dedicated text generators have no usage snapshot. An enabled generator can serve as a fallback, and any credential or request error follows its normal error path. Never rewrite the primary selection on exhaustion, so the next request can use it after reset. When syncing upstream, reuse its quota checks and dispatcher. Drop the fork setting once upstream can honor the same preference independently of new threads.
