# ADR 0029: Extend Codex Full access to file, permission and legacy approvals

Codex's granular policy allows elicitations but can still pause Full access for approvals. Use the [adapter's](../../apps/server/src/orchestration-v2/Adapters/CodexAdapter.ts) same Full access check for commands, file changes, permissions and legacy command/patch requests. Never override an explicit approval or sandbox policy. Leave managed-network command requests and elicitations to upstream.

Upstream `41d71e9a92` handles only modern commands automatically. Drop the extra branches when upstream covers the remaining requests. Test pending approvals in Supervised mode and actual replies in Full access.
