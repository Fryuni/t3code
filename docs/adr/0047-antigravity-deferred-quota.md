# ADR 0047: Detect Antigravity quota failures after prompt settlement

Antigravity can report exhaustion on a background wake after `session/prompt` returns. Before the open-reply timeout, match the native message ID to an error step in that session, not quoted warnings or older failures. Anchor relative resets to the first chunk's receipt even for buffered wakes, fail open foreground tools and use normal usage-limit recovery.

Upstream `41d71e9a92` detects blank replies, not their cause. Keep that check and the [Antigravity-specific lookup](../../apps/server/src/provider/acp/AntigravityTurnOutcome.ts) until native settlement reports deferred quota failures directly.
