# ADR 0031: Negotiate OhMyPi RPC v2 for large catalogs

OhMyPi's v1 frame limit can reject `get_available_models` for large accounts. In the [Pi transport](../../packages/provider-pi/src/server/rpc.ts), negotiate v2 only when `ready` advertises it. Gate subsequent requests on negotiation and retry a pre-ready transport overflow once after success. Validate and bound `rpc_chunk` sequences before decoding the assembled UTF-8 payload. Plain Pi must not wait for `ready`.

Upstream `41d71e9a92` rejects oversized records but does not support chunked replies. Keep its pending-request error routing and remove the fork transport extension once upstream negotiates and reassembles v2 frames.
