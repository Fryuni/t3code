# ADR 0033: Reconcile Desktop CORS response headers for origin-stripped requests

- Status: accepted
- Date: 2026-11-28
- Compared with upstream: `pingdotgg/t3code` at `bba2261476` (2026-12-24)

Upstream added [`RemoteRequestHeaders.ts`](../../apps/desktop/src/window/RemoteRequestHeaders.ts)
([pingdotgg/t3code#41092](https://github.com/pingdotgg/t3code/pull/41092)) so outbound main-window
requests strip Electron's synthetic `Origin` (`t3code://app` / `t3code-dev://app`) and
`Sec-Fetch-*` headers before sending, preventing origin-checking reverse proxies from rejecting
Desktop with `403`.

Chromium still enforces CORS on the corresponding HTTP(S) responses against `desktopOrigin` even
after `onBeforeSendHeaders` strips `Origin`. Reverse proxies and CORS middleware that reflect the
request's `Origin` header (for example Caddy's `>Access-Control-Allow-Origin
"{http.request.header.Origin}"` or nginx `$http_origin`) or only emit CORS headers when `Origin` is
present then return an empty or missing `Access-Control-Allow-Origin` header, causing Desktop to
fail requests such as `GET /.well-known/t3/environment` with `HttpClientError: Transport error`.
Preflight `OPTIONS` responses intercepted by a proxy can also omit headers T3 sends (such as
`DPoP`) or fail credentialed fetches.

[`installMainWindowRemoteRequestHeaderPolicy`](../../apps/desktop/src/window/RemoteRequestHeaders.ts)
tracks each HTTP(S) request ID whose `Origin` header it stripped (along with any preflight
`Access-Control-Request-Method` and `Access-Control-Request-Headers`), reconciles the response's
CORS headers in `onHeadersReceived` for `desktopOrigin` (`Access-Control-Allow-Origin`,
`Access-Control-Allow-Credentials`, and preflight `Access-Control-Allow-Methods` /
`Access-Control-Allow-Headers`), and cleans up tracking on non-stripped redirect legs,
`onCompleted`, `onErrorOccurred`, and window detach. Preserved requests (Clerk, dev loopback,
subframes, sandboxed iframes, other webContents) and WebSocket upgrades are untouched.

Preserve when updating from upstream unless upstream reconciles CORS response headers (or otherwise
avoids Chromium CORS rejection for origin-stripped main-window requests) itself, in which case drop
this fork change in favor of upstream's implementation.
