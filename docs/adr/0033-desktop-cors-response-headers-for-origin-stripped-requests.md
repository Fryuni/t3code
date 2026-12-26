# ADR 0033: Reconcile desktop CORS responses only for stripped requests

Upstream strips Electron's synthetic Origin on outbound main-window requests.
A proxy reflecting that header now returns an empty or missing allow-origin,
but Chromium still checks the response against the desktop origin.

Track only HTTP(S) requests whose Origin was stripped. Replace conflicting
origin and credentials headers case-insensitively and merge preflight methods
and headers without dropping existing values. Clear tracking on preserved
redirect legs, completion, failure and detach. Leave subframes, other windows,
Clerk, development exceptions and WebSockets outside response reconciliation.
Drop this when upstream handles origin-reflecting proxies end to end.
