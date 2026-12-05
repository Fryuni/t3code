import { describe, expect, it } from "vite-plus/test";

import {
  deriveAuthClientMetadata,
  isRemoteReachableServer,
  resolveLegacySessionCookieName,
  resolveSessionCookieName,
} from "./utils.ts";

describe("deriveAuthClientMetadata", () => {
  it("records the forwarded client address of a request proxied by Tailscale Serve", () => {
    const metadata = deriveAuthClientMetadata({
      request: {
        headers: {
          "x-forwarded-for": "100.64.0.2",
          "x-forwarded-host": "host-a.tailnet-name.ts.net",
          "x-forwarded-proto": "https",
        },
        source: { remoteAddress: "127.0.0.1" },
      } as never,
    });

    expect(metadata.ipAddress).toBe("100.64.0.2");

    const direct = deriveAuthClientMetadata({
      request: {
        headers: { "x-forwarded-for": "100.64.0.2" },
        source: { remoteAddress: "192.168.1.20" },
      } as never,
    });
    expect(direct.ipAddress).toBe("192.168.1.20");
  });
});

describe("session cookie isolation", () => {
  it("isolates loopback web servers by port and server state", () => {
    const first = resolveSessionCookieName({
      mode: "web",
      port: 5775,
      host: "127.0.0.1",
      publicUrl: undefined,
      instanceKey: "/tmp/t3-agent-one",
      environmentId: "environment-one",
      development: true,
    });
    const second = resolveSessionCookieName({
      mode: "web",
      port: 5775,
      host: "127.0.0.1",
      publicUrl: undefined,
      instanceKey: "/tmp/t3-agent-two",
      environmentId: "environment-two",
      development: true,
    });

    expect(first).toMatch(/^t3_session_5775_[a-f0-9]{12}$/);
    expect(second).toMatch(/^t3_session_5775_[a-f0-9]{12}$/);
    expect(first).not.toBe(second);
  });

  // regression: #8085 isolate remote web session cookies
  it("isolates remote web servers by server state", () => {
    const first = resolveSessionCookieName({
      mode: "web",
      port: 3773,
      host: "192.168.1.50",
      publicUrl: undefined,
      instanceKey: "/srv/t3-one",
      environmentId: "environment-one",
      development: false,
    });
    const second = resolveSessionCookieName({
      mode: "web",
      port: 5775,
      host: "192.168.1.50",
      publicUrl: undefined,
      instanceKey: "/srv/t3-two",
      environmentId: "environment-two",
      development: false,
    });

    expect(first).toMatch(/^t3_session_[a-f0-9]{12}$/);
    expect(second).toMatch(/^t3_session_[a-f0-9]{12}$/);
    expect(first).not.toBe(second);
  });

  it("keeps a proxied loopback server's cookie stable when its internal port moves", () => {
    // `--public-url` servers keep binding 127.0.0.1, but browsers only ever see
    // the proxy origin. Port-scoped names would log everyone out whenever the
    // server restarted onto a different internal port.
    const first = resolveSessionCookieName({
      mode: "web",
      port: 3773,
      host: "127.0.0.1",
      publicUrl: new URL("https://t3.example.com"),
      instanceKey: "/srv/t3",
      environmentId: "environment-one",
      development: false,
    });
    const second = resolveSessionCookieName({
      mode: "web",
      port: 3774,
      host: "127.0.0.1",
      publicUrl: new URL("https://t3.example.com"),
      instanceKey: "/srv/t3",
      environmentId: "environment-one",
      development: false,
    });

    expect(first).toMatch(/^t3_session_[a-f0-9]{12}$/);
    expect(first).toBe(second);
  });

  it("keeps loopback-only servers port-scoped when no public URL is advertised", () => {
    expect(
      resolveSessionCookieName({
        mode: "web",
        port: 3773,
        host: "127.0.0.1",
        publicUrl: undefined,
        instanceKey: "/srv/t3",
        environmentId: "environment-one",
        development: false,
      }),
    ).toMatch(/^t3_session_3773_[a-f0-9]{12}$/);
  });

  it("does not treat a loopback public URL as remotely reachable", () => {
    expect(
      isRemoteReachableServer({
        host: "127.0.0.1",
        publicUrl: new URL("http://localhost:8080"),
      }),
    ).toBe(false);
    expect(
      isRemoteReachableServer({ host: "127.0.0.1", publicUrl: new URL("https://t3.example.com") }),
    ).toBe(true);
    expect(isRemoteReachableServer({ host: "0.0.0.0", publicUrl: undefined })).toBe(true);
  });

  it("still accepts the bare legacy cookie once a wildcard-bound server moves behind a proxy", () => {
    expect(
      resolveLegacySessionCookieName({
        mode: "web",
        host: "127.0.0.1",
        publicUrl: new URL("https://t3.example.com"),
        development: false,
      }),
    ).toBe("t3_session");
    expect(
      resolveLegacySessionCookieName({
        mode: "web",
        host: "127.0.0.1",
        publicUrl: undefined,
        development: false,
      }),
    ).toBeUndefined();
  });

  it("keeps a proxied desktop backend's cookie stable across its port scan", () => {
    // DesktopApp scans upward from 3773, so a restart can land on a new port
    // while the proxy origin stays put.
    const first = resolveSessionCookieName({
      mode: "desktop",
      port: 3773,
      host: "127.0.0.1",
      publicUrl: new URL("https://t3.example.com"),
      instanceKey: "/tmp/desktop",
      environmentId: "environment-one",
      development: false,
    });
    const second = resolveSessionCookieName({
      mode: "desktop",
      port: 3774,
      host: "127.0.0.1",
      publicUrl: new URL("https://t3.example.com"),
      instanceKey: "/tmp/desktop",
      environmentId: "environment-one",
      development: false,
    });

    expect(first).toMatch(/^t3_session_[a-f0-9]{12}$/);
    expect(first).toBe(second);
  });

  it("keeps ordinary desktop access port-scoped", () => {
    const loopbackPublicUrl = resolveSessionCookieName({
      mode: "desktop",
      port: 3773,
      host: "127.0.0.1",
      publicUrl: new URL("http://localhost:8080"),
      instanceKey: "/tmp/desktop",
      environmentId: "environment-one",
      development: false,
    });
    const developmentPublicUrl = resolveSessionCookieName({
      mode: "desktop",
      port: 3773,
      host: "127.0.0.1",
      publicUrl: new URL("https://t3.example.com"),
      instanceKey: "/tmp/desktop",
      environmentId: "environment-one",
      development: true,
    });
    const wildcardBound = resolveSessionCookieName({
      mode: "desktop",
      port: 3773,
      host: "0.0.0.0",
      publicUrl: undefined,
      instanceKey: "/tmp/desktop",
      environmentId: "environment-one",
      development: false,
    });
    const wildcardBoundLoopbackPublicUrl = resolveSessionCookieName({
      mode: "desktop",
      port: 3773,
      host: "0.0.0.0",
      publicUrl: new URL("http://localhost:8080"),
      instanceKey: "/tmp/desktop",
      environmentId: "environment-one",
      development: false,
    });

    expect(loopbackPublicUrl).toBe("t3_session_3773");
    expect(developmentPublicUrl).toBe("t3_session_3773");
    // Network-exposed desktop backends predate --public-url; renaming their
    // cookie would sign every existing client out.
    expect(wildcardBound).toBe("t3_session_3773");
    expect(wildcardBoundLoopbackPublicUrl).toBe("t3_session_3773");
  });
});
