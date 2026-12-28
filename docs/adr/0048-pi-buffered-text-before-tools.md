# ADR 0048: Bound Pi tool ordering work by buffered text

Keep upstream's ordering of streamed text and reasoning before a tool call.
Pi content indexes can be sparse. Scanning every lower number blocks other
sessions on the server. Flush only unpublished earlier blocks of the current
message in index order. Drop this change when upstream also bounds the work
by buffered blocks.
