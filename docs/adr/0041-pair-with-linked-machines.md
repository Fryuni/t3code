# ADR 0041: Pair a device with a server’s linked machines

- Status: accepted
- Date: 2026-12-17

Setting up another device used to require fetching a code from each machine, even when a server the device already trusted could request those codes. Let the user add that server’s eligible machines in one action.

Use the same client pairing flow as **Connect to interact**. Only ask over healthy, full-access links, and skip every saved environment, including disabled ones. Keep pairing user-initiated and limited to the selected server’s own links. The device verifies each destination and redeems its one-time credential directly. A successful pairing survives failures elsewhere in the batch.

When syncing upstream, reuse its permission checks, route validation and pairing limits. Drop this action when upstream offers equivalent batch pairing on all clients. Keep server-to-server linking and device pairing independent.
