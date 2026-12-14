# ADR 0040: Choose a fallback for text generation when quota runs out

- Status: accepted
- Date: 2026-12-14
- Compared with upstream: `pingdotgg/t3code` at `4c852816e` (2026-12-14)

A small text generation model can share the new-thread model's quota. The thread fallback does not select a model for background tasks, and automatic selection can miss the user's second subscription or pick a more expensive model.

Keep a separate preference per environment. When a provider reports an exhausted window for the effective text generation model, prefer the saved instance, model and options for that request. Tasks using a different dedicated model retain their existing behavior. Check project permissions, provider readiness, model support and quota before switching. Review guides still require an agent that can read the checkout.

Keep automatic selection when the preference is absent or fails the checks above. Dedicated text generators have no usage snapshot. An enabled generator can serve as a fallback, and any credential or request error follows its normal error path. Never rewrite the primary selection on exhaustion, so the next request can use it after reset. When syncing upstream, reuse its quota checks and dispatcher. Drop the fork setting once upstream can honor the same preference independently of new threads.
