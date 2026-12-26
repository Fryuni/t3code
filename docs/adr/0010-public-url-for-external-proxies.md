# ADR 0010: Declare a public URL for servers behind an external proxy

An external proxy can expose a loopback listener without the server managing
TLS or binding a public interface. The operator sets `--public-url` or
`T3CODE_PUBLIC_URL` at startup, not in client settings. Accept only an HTTP(S)
origin: the app, WebSocket, API and OAuth routes all live at the root.

- Advertise this origin for startup, pairing, access settings and peer links.
  Keep explicit Tailscale overrides and local CLI/browser access. Pairing codes
  and URLs must come from the same selected server. Reuse upstream's address
  filters and share builders; peer links require HTTPS or Tailscale HTTP.
- Treat a non-loopback public origin as remote exposure for pairing and managed
  policy even on a loopback listener. Use environment-based cookie names for
  proxied servers so a changing listener port doesn't lose the session. Preserve
  existing cookie behavior for servers without a public URL.
- A proxy may rewrite Host to loopback or drop the scheme or port. Use the
  configured origin for discovery, OAuth resources and external uploads without
  replacing unrelated HTTPS, tunnel or SSH origins. Preserve direct resource
  matches through token exchange. For DPoP, check the direct URL first and only
  retry a URL mismatch at the resolved origin with the same path. Never derive
  an alternate host from the proof or arbitrary forwarded headers.
- Only the primary desktop backend owns the URL. Pass it explicitly to a WSL
  primary and strip it from secondary and development servers to avoid claiming
  the parent server's address.

Keep upstream's connection and authentication machinery. Remove these extensions
when upstream can advertise and authenticate a proxy origin independently of
the bind address. See [Remote access](../user/remote-access.md#external-reverse-proxy).
