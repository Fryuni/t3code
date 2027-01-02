# ADR 0049: Launch a captain through MCP

The upstream launch service accepts a captain request, but the MCP launch
tool rejected the same field. Forward an explicit `captain: true` from
`t3_thread_launch` so clients can start a coordinating thread without
changing an existing thread's role. Keep ordinary launches unchanged.

The destination controls T3 Captains through Labs. Use its launch service
and keep linked delegated tasks and workflow steps out of the captain role.
Drop this extension once upstream exposes the same top-level launch option
and enforces those limits.
