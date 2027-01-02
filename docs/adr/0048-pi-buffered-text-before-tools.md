# ADR 0048: Bound Pi tool ordering work by buffered text

Keep upstream's ordering of streamed text and reasoning before a tool call.
Pi content indexes can be sparse. Scanning every lower number blocks other
sessions on the server. Flush only unpublished earlier blocks of the current
message in index order. Drop this change when upstream also bounds the work
by buffered blocks.

Upstream `8e6609e313` also flushes new deltas on previously published
blocks. Put those blocks back in the pending set when another flush is
scheduled so the same ordering holds without scanning sparse indexes.
