# ADR 0025: Select OhMyPi presets without changing global configuration

OhMyPi's `/modelpreset switch` changes every running session, including terminals. The [Pi provider](../../packages/provider-pi/src/server/presets.ts) instead discovers `preset:<name>` models from the active `omp` profile. A failed preset lookup must not discard the RPC inventory or rule out cached presets. Require a default role; use its model capabilities and let an explicit selector suffix override the preset's thinking level unless the full ID exists.

Keep an atomic, session-owned overlay last in `PI_CONFIG_FILES` across respawns. On selection, reread the preset, mask omitted roles with `null`, and clear the overlay on return to a plain model, even after a failed switch. Role changes follow omp's asynchronous reload; apply the main model immediately through the same RPC timeout, thinking reset and tier handling as plain models. Background text generation uses only the main model, not the role overlay.

Upstream `41d71e9a92` has no session-local presets. Keep `PI_OFFLINE=1` for short-lived launches while omp rejects Pi's `--offline` flag. Prefer native session-scoped preset support when available; global writes are not equivalent. Large inventories also need [RPC v2](0031-pi-rpc-protocol-v2-chunked-frames.md).
