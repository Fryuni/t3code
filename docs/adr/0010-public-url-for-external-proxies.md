# ADR 0010: Declare a public URL for servers behind an external proxy

- Status: accepted
- Date: 2026-10-04
- Tracking: [Fryuni/t3code#7](https://github.com/Fryuni/t3code/pull/7)
- Compared with upstream: `pingdotgg/t3code` at `bba2261476` (2026-12-24)

Upstream works out whether a server is reachable from other machines by looking
only at the address it binds. Its remote routes are binding a LAN or tailnet
interface, Tailscale Serve (which the server configures itself), desktop network
access, and the T3 Connect relay. A user who runs their own proxy or tunnel
(nginx, Caddy, Traefik, Cloudflare Tunnel, an ingress) to handle TLS and routing,
while the server stays on `127.0.0.1`, gets loopback URLs in every startup link,
QR code, and `t3 pair` output, plus hints to run `t3 up` or restart with a
non-loopback host, which push them to expose the raw port. On desktop with network access off,
Settings shows no pairing links at all. `T3CODE_DESKTOP_HTTPS_ENDPOINTS` is the
closest upstream setting, but it only adds desktop endpoints: it does not change
auth policy, cookie names, headless output, or `t3 pair`, it labels every endpoint
public, and Settings hides it while network access is off.

Upstream loads the CLI lazily ([#57461](https://github.com/pingdotgg/t3code/pull/57461)).
Keep the public origin parser in the shared server flags so the CLI and environment
use the same validation without loading server configuration for unrelated commands.

The fork adds `--public-url` and `T3CODE_PUBLIC_URL` (the flag wins) on `t3`,
`t3 serve`, and `t3 start`. The value is an origin the operator declares; it does
not change the bind address. When it is set:

- Every place that advertises the server uses it: the headless startup output and
  QR code, the web-mode startup pairing link, `server-runtime.json` and therefore a
  later `t3 pair`, `server.getConfig`, and the default endpoint in **Settings →
  Connections**. `t3 pair --tailscale` still wins. Local CLI calls such as
  `t3 project` keep talking to the recorded loopback `origin`.
- Auth treats a non-loopback public URL as remote-reachable
  ([`isRemoteReachableServer`](../../apps/server/src/auth/utils.ts)), so web
  servers report `remote-reachable` and desktop servers add one-time-token pairing.
- Session cookie names use the environment identity (`t3_session_<hash>`) instead
  of the port, for web servers and for desktop servers whose public URL is
  non-loopback.
- Environment linking and MCP OAuth honor it behind a proxy.
  [`requestOrigin`](../../apps/server/src/requestUrl.ts) resolves to `publicUrl`
  when a request arrives with a loopback `Host` (because the proxy rewrote
  `Host` to the loopback listener) or with the public URL's hostname and either
  its port or no explicit port when `Host` was forwarded over HTTP or with a
  non-default HTTPS port stripped (as nginx `Host $host` does), while keeping
  distinct origins such as T3 Connect tunnels or an HTTPS Tailscale Serve origin
  on the same hostname intact.
  Clients sign the URL they reached, not the proxy's upstream URL. Keep
  [DPoP verification](../../apps/server/src/auth/dpop.ts) consistent across token
  exchange, authenticated HTTP and WebSocket upgrades: accept the direct URL
  first (including SSH forwards), then on a URL mismatch only, check the same
  path at the resolved origin. Never take an alternate host from a forwarded
  header or the proof itself. Preserve this until upstream handles both origins.
  [`McpOAuth`](../../apps/server/src/auth/McpOAuth.ts) and
  [`mcpOAuthHttp`](../../apps/server/src/auth/mcpOAuthHttp.ts) use it for
  discovery metadata, authorization `resource` validation, and token exchange so
  peer linking does not fail with `"This server only issues tokens for http://localhost:.../mcp."`,
  while still honoring an explicit `resource` matching the request's direct
  origin (such as an SSH-forwarded loopback peer link) across authorization and
  token exchange.
  [`McpHttpServer`](../../apps/server/src/mcp/McpHttpServer.ts) uses it for
  `WWW-Authenticate` `resource_metadata` and outside/linked client upload URLs
  (local in-thread agents keep the loopback origin). On clients,
  [`linkableMachines`](../../packages/client-runtime/src/linkRequest.ts) lists a
  peer-linkable (non-loopback HTTPS or Tailscale HTTP) `serverConfig.publicUrl`
  ahead of `directEndpoints` and saved routes (deduplicated by origin), so link
  pickers, batch linking, link-back offers, and the Environments map have a
  reachable address even when the client connects over loopback or SSH, without
  offering plain LAN HTTP public URLs that `PeerLinks` refuses.

It accepts only an HTTP(S) origin with no credentials, path, query, or fragment.
The web app, `/ws`, `/api`, `/oauth`, and `/.well-known` are all mounted at the
root, so serving T3 Code under a sub-path is out of scope.

The server does not check that the URL is reachable. A typo advertises a dead
address and still switches auth to remote-reachable, the same failure mode as
`T3CODE_DESKTOP_HTTPS_ENDPOINTS`. Changing it takes a restart, and removing the flag
or variable returns to upstream's address selection.

Cookie names matter for proxies that follow the port. Web mode picks a free port
and desktop scans upward from 3773, so a restart can land on another port. A proxy
pinned to one upstream port breaks then anyway, and a server started with a fixed
`--port` already had a stable name. The identity-keyed name helps proxies that
follow the port, such as the Tailscale Serve mapping `t3 pair --tailscale` repairs
or a proxy driven by `server-runtime.json`. Names change once when the URL is first
set, so browsers paired before may have to pair again. Network-exposed desktop
servers (`0.0.0.0`) without a public URL keep `t3_session_<port>`, because renaming
it would sign out their existing clients. Proxied web servers also keep accepting
the bare legacy `t3_session` cookie, as remote web servers do, so a user who ran
`--host 0.0.0.0` behind the same proxy before upstream's per-instance names is not
signed out by moving to loopback plus `--public-url`.

[`withPublicUrlEndpoint`](../../packages/client-runtime/src/environmentAccess.ts)
builds the Settings endpoint with the shared `createAdvertisedEndpoint`. Its
reachability label is a guess from the host name, using the shared
`hostClassification` helpers: loopback (including any `127.` name), tailnet
(`100.64.0.0/10`, `*.ts.net`) as private-network, private addresses, `.local`,
`.home.arpa`, and single-label names as LAN, and anything else as public. A split-horizon name that only resolves inside
a network is labelled public; the label only changes the share hint. app.t3.codes
can use the endpoint only when the URL is `https`. On desktop it also enables the
pairing-link section and endpoint description while network access is off. In web
mode it becomes the default for copied pairing links and the QR code wherever the
browser is, including the public origin itself; the current-origin link is only the
fallback when no public URL is set. An `https` URL therefore yields an app.t3.codes
link carrying the server as `host`, as Tailscale HTTPS endpoints do, and an `http`
URL yields `<public URL>/pair`.

On desktop the URL belongs to the primary environment only. A Windows, macOS, or
Linux primary inherits `T3CODE_PUBLIC_URL` from the app's environment. A WSL primary
gets it as an explicit `--public-url` argument, because WSLENV does not reliably
translate URLs. The secondary WSL backend has the variable removed and gets no
argument, so two backends never claim one proxy origin. A desktop app launched from
the dock, Start menu, or a launcher does not read shell profiles (the login-shell
import only copies a fixed list such as `PATH`), so the variable must be set at the
OS level or the app started from a terminal.

Upstream then made a background service with no `T3CODE_HOST` listen on every
interface but serve only private-network connections
([pingdotgg/t3code#24588](https://github.com/pingdotgg/t3code/pull/24588)), and later
made that opt-in ([pingdotgg/t3code#27996](https://github.com/pingdotgg/t3code/pull/27996)):
`t3 service install` writes `T3CODE_LAN=false` for a new service, which stays on
loopback until `t3 up --lan`, while a service installed before `T3CODE_LAN` keeps
listening; `t3 serve --lan` opts a terminal server in. A public URL still wins as the
advertised address, and `t3 pair` drops the "local network only" note when one is
recorded. With local network access on, the proxy must reach the server over loopback
or a private network; a proxy connecting from a public address needs `T3CODE_HOST` set.
[Remote access](../user/remote-access.md#external-reverse-proxy) tells service users to
set `T3CODE_HOST=127.0.0.1` beside the public URL, which holds under either default;
`t3 up` then reports that `T3CODE_HOST` overrides its network choice.

Upstream now decides the auth policy with `resolveServerAuthPolicy` and treats only
`localhost` and loopback literals as loopback
([pingdotgg/t3code#27197](https://github.com/pingdotgg/t3code/pull/27197)), so a public URL
named `127.0.0.1.nip.io` now counts as remote-reachable. The Settings label still calls
such a name loopback, since it resolves to the server's own machine. The fork's
`isRemoteReachableServer` wraps that rule, and `resolveServerAuthPolicy` reads it, so the
server's managed-policy check sees a public-URL server as remote-reachable too. A policy
that refuses remote clients therefore refuses to start such a server, with upstream's
"cannot listen on" message naming the loopback host.

Upstream's headless startup output now warns that a non-loopback address uses plain HTTP
([pingdotgg/t3code#38813](https://github.com/pingdotgg/t3code/pull/38813)). An `https` public
URL is usually TLS terminated by the operator's proxy, so the warning must skip it; an `http`
public URL still gets it. **Implemented upstream:** to print the Tailscale Serve address, upstream's
[`formatHeadlessServeOutput`](../../apps/server/src/startupAccess.ts) now skips the warning for any
`https` connection string ([pingdotgg/t3code#53127](https://github.com/pingdotgg/t3code/pull/53127)),
so the fork dropped its own check at `6c62554d0`. That output now prefers a published Tailscale
Serve origin over `resolveServeConnectionString`, as `t3 pair --tailscale` already wins over the
public URL. Upstream's background service now prints only its
address and the `t3 pair` hint instead of pairing details
([pingdotgg/t3code#43052](https://github.com/pingdotgg/t3code/pull/43052)); both outputs read the
address from `resolveServeConnectionString`, which prefers the public URL. Upstream's web
mode now prints the startup pairing URL in the terminal and opens the browser on the pairing
page without the token ([pingdotgg/t3code#49261](https://github.com/pingdotgg/t3code/pull/49261));
the printed URL uses the public URL, and the browser still opens the local origin, since it runs
on the server's machine.

There is no settings UI or desktop IPC for it. The public URL is a fact about the
deployment, owned by whoever runs the proxy, so it is configured where the server
starts, in line with the "Change network exposure where the server starts" copy.
Upstream added mobile pairing links and shared the URL builders
([#62881](https://github.com/pingdotgg/t3code/pull/62881)). Keep those builders and
their address classification. Both mobile clients pass the configured public URL
first through the shared filter that excludes loopback and duplicate origins.
Use the same loopback check for the Settings label and pairing links so a name
like `127.0.0.1.nip.io` cannot point a scanning device at itself.
Use the selected environment’s public URL in Access so the pairing code and
its destination always belong to the same server. The T3 Connect relay is
unaffected: `publicUrl` is part of server config, which clients read over the
WebSocket, not of the environment descriptor the relay serves.
[`scripts/dev-runner.ts`](../../scripts/dev-runner.ts) removes `T3CODE_PUBLIC_URL`
along with the service-launcher variables, because agents run with the server's
environment, and a dev server started inside a public-URL server would otherwise
advertise the parent's origin and use its cookie naming.

The fork's original group also added `t3 wake`, a shared running-server lookup
(`cli/runningServer.ts`), and `T3CODE_THREAD_ID`. The maintainer decided they are no
longer needed, so they were not ported; `t3 pair` keeps upstream's own lookup and
only reads the new `publicUrl` field.

Drop this when upstream lets a server declare a public origin that differs from its
bind address.
