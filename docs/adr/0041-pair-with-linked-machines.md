# ADR 0041: Pair a device with a server’s linked machines

Setting up another device used to require fetching a code from each machine, even when a server the device already trusted could request those codes. Let the user add that server’s eligible machines in one action.

Use the same client pairing flow as **Connect to interact**. Only ask over healthy, full-access links, and skip every saved environment, including disabled ones. Keep pairing user-initiated and limited to the selected server’s own links. The device verifies each destination and redeems its one-time credential directly. A successful pairing survives failures elsewhere in the batch. Serialize pairing by destination and recheck the device’s saved machines before requesting a code so another batch cannot re-enable a disabled machine. Count only attempted pairings in the result.

Refresh the link list when returning to mobile settings because other devices’ changes are not pushed.

When syncing upstream, reuse its permission checks, route validation and pairing limits. Drop this action when upstream offers equivalent batch pairing on all clients. Keep server-to-server linking and device pairing independent.

Upstream `a3193c222b` supplies virtualized link lists and refresh on return.
Use those lists on both mobile clients. The batch action pairs this device,
so it remains separate from the command that links two servers.
