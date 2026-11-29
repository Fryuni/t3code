import { assert, describe, it } from "@effect/vitest";
import type * as Electron from "electron";

import {
  installMainWindowRemoteRequestHeaderPolicy,
  reconcileStrippedOriginResponseHeaders,
  stripDesktopOriginHeaders,
  type MainWindowRequestHeaderPolicy,
} from "./RemoteRequestHeaders.ts";

const packagedPolicy: MainWindowRequestHeaderPolicy = {
  desktopOrigin: "t3code://app",
  mainWebContentsId: 42,
  clerkFrontendApiHostname: "clerk.t3.codes",
  isDevelopment: false,
};

const devPolicy: MainWindowRequestHeaderPolicy = {
  desktopOrigin: "t3code-dev://app",
  mainWebContentsId: 42,
  clerkFrontendApiHostname: "clerk.t3.codes",
  devServerOrigin: "http://devbox.internal:5733",
  isDevelopment: true,
};

describe("RemoteRequestHeaders", () => {
  it.each([
    "https://remote.example.com/.well-known/t3/environment",
    "http://127.0.0.1:8080/api/auth/bootstrap",
    "ws://127.0.0.1:8080/ws?ticket=abc",
    "wss://remote.example.com/ws?ticket=abc",
  ])("strips Origin and Sec-Fetch-* on outbound main-window %s requests", (url) => {
    const headers = stripDesktopOriginHeaders(packagedPolicy, {
      url,
      webContentsId: 42,
      frame: { parent: null },
      requestHeaders: {
        Origin: "t3code://app",
        "Sec-Fetch-Site": "cross-site",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Dest": "empty",
        "sec-fetch-user": "?1",
        Authorization: "Bearer secret",
        DPoP: "proof-jwt",
      },
    });

    assert.deepEqual(headers, {
      Authorization: "Bearer secret",
      DPoP: "proof-jwt",
    });
  });

  it("strips lowercase origin headers and allows null frames (WebSocket upgrades and workers)", () => {
    const headers = stripDesktopOriginHeaders(packagedPolicy, {
      url: "wss://remote.example.com/ws",
      webContentsId: 42,
      frame: null,
      requestHeaders: {
        origin: "t3code://app",
        "Sec-Fetch-Site": "cross-site",
        Upgrade: "websocket",
      },
    });

    assert.deepEqual(headers, {
      Upgrade: "websocket",
    });
  });

  it("preserves headers for Clerk frontend API requests", () => {
    for (const url of ["https://clerk.t3.codes/v1/client", "https://CLERK.T3.CODES./v1/client"]) {
      const headers = stripDesktopOriginHeaders(packagedPolicy, {
        url,
        webContentsId: 42,
        frame: { parent: null },
        requestHeaders: {
          Origin: "t3code://app",
          "Sec-Fetch-Site": "cross-site",
        },
      });
      assert.isUndefined(headers);
    }
  });

  it("preserves headers for dev loopback and exact devServerOrigin, while stripping other ports and remote hosts", () => {
    for (const url of [
      "http://localhost:3773/api/health",
      "http://app.localhost:3773/api/health",
      "http://127.0.0.1:3773/api/health",
      "http://[::1]:3773/api/health",
      "ws://127.0.0.1:3773/ws",
      "http://devbox.internal:5733/api/health",
      "ws://devbox.internal:5733/ws",
    ]) {
      assert.isUndefined(
        stripDesktopOriginHeaders(devPolicy, {
          url,
          webContentsId: 42,
          frame: { parent: null },
          requestHeaders: {
            Origin: "t3code-dev://app",
            "Sec-Fetch-Site": "cross-site",
          },
        }),
      );
    }

    for (const url of [
      "http://devbox.internal:8080/api/auth/bootstrap",
      "https://remote.example.com/api/auth/bootstrap",
    ]) {
      assert.deepEqual(
        stripDesktopOriginHeaders(devPolicy, {
          url,
          webContentsId: 42,
          frame: { parent: null },
          requestHeaders: {
            Origin: "t3code-dev://app",
            "Sec-Fetch-Site": "cross-site",
            "Content-Type": "application/json",
          },
        }),
        { "Content-Type": "application/json" },
      );
    }
  });

  it("never touches sandboxed iframes (Origin: null), subframes, or other webContents", () => {
    assert.isUndefined(
      stripDesktopOriginHeaders(packagedPolicy, {
        url: "https://remote.example.com/api/test",
        webContentsId: 42,
        frame: { parent: null },
        requestHeaders: {
          Origin: "null",
          "Sec-Fetch-Site": "cross-site",
        },
      }),
    );

    assert.isUndefined(
      stripDesktopOriginHeaders(packagedPolicy, {
        url: "https://remote.example.com/api/test",
        webContentsId: 42,
        frame: { parent: {} },
        requestHeaders: {
          Origin: "t3code://app",
          "Sec-Fetch-Site": "cross-site",
        },
      }),
    );

    assert.isUndefined(
      stripDesktopOriginHeaders(packagedPolicy, {
        url: "https://remote.example.com/api/test",
        webContentsId: 99,
        frame: { parent: null },
        requestHeaders: {
          Origin: "t3code://app",
          "Sec-Fetch-Site": "cross-site",
        },
      }),
    );

    assert.isUndefined(
      stripDesktopOriginHeaders(packagedPolicy, {
        url: "https://remote.example.com/api/test",
        webContentsId: undefined,
        frame: null,
        requestHeaders: {
          Origin: "t3code://app",
          "Sec-Fetch-Site": "cross-site",
        },
      }),
    );

    assert.isUndefined(
      stripDesktopOriginHeaders(packagedPolicy, {
        url: "https://remote.example.com/api/test",
        webContentsId: 42,
        frame: { parent: null },
        requestHeaders: {
          "Sec-Fetch-Site": "cross-site",
        },
      }),
    );
  });

  it("reconciles empty, missing, and mismatched CORS response headers for stripped requests", () => {
    // Echoing reverse proxies (e.g. Caddy `{http.request.header.Origin}`) emit an empty ACAO header
    // when Desktop strips `Origin` on send.
    assert.deepEqual(
      reconcileStrippedOriginResponseHeaders(
        packagedPolicy,
        {},
        {
          "content-type": ["application/json"],
          "access-control-allow-origin": [""],
          "access-control-allow-credentials": ["true"],
          "access-control-expose-headers": ["Content-Length, Content-Range"],
          vary: ["Origin"],
        },
      ),
      {
        "content-type": ["application/json"],
        "access-control-expose-headers": ["Content-Length, Content-Range"],
        vary: ["Origin"],
        "Access-Control-Allow-Origin": ["t3code://app"],
        "Access-Control-Allow-Credentials": ["true"],
      },
    );

    assert.deepEqual(
      reconcileStrippedOriginResponseHeaders(
        packagedPolicy,
        {},
        {
          "content-type": ["application/json"],
        },
      ),
      {
        "content-type": ["application/json"],
        "Access-Control-Allow-Origin": ["t3code://app"],
        "Access-Control-Allow-Credentials": ["true"],
      },
    );

    assert.deepEqual(
      reconcileStrippedOriginResponseHeaders(
        packagedPolicy,
        {},
        {
          "Access-Control-Allow-Origin": ["*"],
          "access-control-allow-origin": ["https://app.t3.codes"],
        },
      ),
      {
        "Access-Control-Allow-Origin": ["t3code://app"],
        "Access-Control-Allow-Credentials": ["true"],
      },
    );

    assert.isUndefined(reconcileStrippedOriginResponseHeaders(packagedPolicy, {}, undefined));
  });

  it("merges requested preflight method and headers without duplicates", () => {
    assert.deepEqual(
      reconcileStrippedOriginResponseHeaders(
        packagedPolicy,
        {
          accessControlRequestMethod: "POST",
          accessControlRequestHeaders: "authorization, content-type, dpop",
        },
        {
          "access-control-allow-origin": [""],
          "access-control-allow-methods": ["GET, POST, OPTIONS"],
          "access-control-allow-headers": [
            "Authorization, Content-Type, X-T3-Orchestration-Protocol",
          ],
        },
      ),
      {
        "Access-Control-Allow-Origin": ["t3code://app"],
        "Access-Control-Allow-Credentials": ["true"],
        "Access-Control-Allow-Methods": ["GET, POST, OPTIONS"],
        "Access-Control-Allow-Headers": [
          "Authorization, Content-Type, X-T3-Orchestration-Protocol, dpop",
        ],
      },
    );

    assert.deepEqual(
      reconcileStrippedOriginResponseHeaders(
        packagedPolicy,
        {
          accessControlRequestMethod: "DELETE",
          accessControlRequestHeaders: "dpop",
        },
        {},
      ),
      {
        "Access-Control-Allow-Origin": ["t3code://app"],
        "Access-Control-Allow-Credentials": ["true"],
        "Access-Control-Allow-Methods": ["DELETE"],
        "Access-Control-Allow-Headers": ["dpop"],
      },
    );
  });

  it("wires webRequest lifecycle handlers and cleans up tracked requests", () => {
    type BeforeSendListener = (
      details: Electron.OnBeforeSendHeadersListenerDetails,
      callback: (response: Electron.BeforeSendResponse) => void,
    ) => void;
    type HeadersReceivedListener = (
      details: Electron.OnHeadersReceivedListenerDetails,
      callback: (response: Electron.HeadersReceivedResponse) => void,
    ) => void;
    type CompletedListener = (details: Electron.OnCompletedListenerDetails) => void;
    type ErrorListener = (details: Electron.OnErrorOccurredListenerDetails) => void;

    const listeners: {
      onBeforeSend: BeforeSendListener | null;
      onHeadersReceived: HeadersReceivedListener | null;
      onCompleted: CompletedListener | null;
      onErrorOccurred: ErrorListener | null;
    } = {
      onBeforeSend: null,
      onHeadersReceived: null,
      onCompleted: null,
      onErrorOccurred: null,
    };

    const fakeSession = {
      webRequest: {
        onBeforeSendHeaders: (filterOrListener: unknown, listener?: BeforeSendListener | null) => {
          listeners.onBeforeSend = filterOrListener === null ? null : (listener ?? null);
        },
        onHeadersReceived: (
          filterOrListener: unknown,
          listener?: HeadersReceivedListener | null,
        ) => {
          listeners.onHeadersReceived = filterOrListener === null ? null : (listener ?? null);
        },
        onCompleted: (filterOrListener: unknown, listener?: CompletedListener | null) => {
          listeners.onCompleted = filterOrListener === null ? null : (listener ?? null);
        },
        onErrorOccurred: (filterOrListener: unknown, listener?: ErrorListener | null) => {
          listeners.onErrorOccurred = filterOrListener === null ? null : (listener ?? null);
        },
      },
    } as unknown as Pick<Electron.Session, "webRequest">;

    const detach = installMainWindowRemoteRequestHeaderPolicy(fakeSession, packagedPolicy);
    assert.isNotNull(listeners.onBeforeSend);
    assert.isNotNull(listeners.onHeadersReceived);
    assert.isNotNull(listeners.onCompleted);
    assert.isNotNull(listeners.onErrorOccurred);

    const runBeforeSend = (
      partial: Partial<Electron.OnBeforeSendHeadersListenerDetails> & {
        id: number;
        url: string;
        method: string;
        requestHeaders: Record<string, string>;
      },
    ): Electron.BeforeSendResponse => {
      let result: Electron.BeforeSendResponse = {};
      listeners.onBeforeSend!(
        {
          webContentsId: 42,
          frame: { parent: null } as Electron.WebFrameMain,
          ...partial,
        } as Electron.OnBeforeSendHeadersListenerDetails,
        (response) => {
          result = response;
        },
      );
      return result;
    };

    const runHeadersReceived = (
      id: number,
      url: string,
      responseHeaders: Record<string, string[]>,
    ): Electron.HeadersReceivedResponse => {
      let result: Electron.HeadersReceivedResponse = {};
      listeners.onHeadersReceived!(
        { id, url, responseHeaders } as Electron.OnHeadersReceivedListenerDetails,
        (response) => {
          result = response;
        },
      );
      return result;
    };

    // 1. Normal stripped HTTPS GET reconciles empty proxy ACAO header and cleans up on completion.
    const send1 = runBeforeSend({
      id: 1,
      url: "https://t3.note.lferraz.dev/.well-known/t3/environment",
      method: "GET",
      requestHeaders: { Origin: "t3code://app", "Sec-Fetch-Mode": "cors" },
    });
    assert.deepEqual(send1.requestHeaders, {});
    const recv1 = runHeadersReceived(1, "https://t3.note.lferraz.dev/.well-known/t3/environment", {
      "access-control-allow-origin": [""],
      "content-type": ["application/json"],
    });
    assert.deepEqual(recv1.responseHeaders, {
      "content-type": ["application/json"],
      "Access-Control-Allow-Origin": ["t3code://app"],
      "Access-Control-Allow-Credentials": ["true"],
    });
    listeners.onCompleted!({ id: 1 } as Electron.OnCompletedListenerDetails);
    assert.deepEqual(
      runHeadersReceived(1, "https://t3.note.lferraz.dev/.well-known/t3/environment", {
        "access-control-allow-origin": [""],
      }),
      {},
    );

    // 2. Stripped OPTIONS preflight merges requested method and headers.
    runBeforeSend({
      id: 2,
      url: "https://t3.note.lferraz.dev/api/auth/bootstrap",
      method: "OPTIONS",
      requestHeaders: {
        Origin: "t3code://app",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type, dpop",
      },
    });
    const recv2 = runHeadersReceived(2, "https://t3.note.lferraz.dev/api/auth/bootstrap", {
      "access-control-allow-origin": [""],
      "access-control-allow-methods": ["GET, OPTIONS"],
      "access-control-allow-headers": ["Authorization, Content-Type"],
    });
    assert.deepEqual(recv2.responseHeaders, {
      "Access-Control-Allow-Origin": ["t3code://app"],
      "Access-Control-Allow-Credentials": ["true"],
      "Access-Control-Allow-Methods": ["GET, OPTIONS, POST"],
      "Access-Control-Allow-Headers": ["Authorization, Content-Type, dpop"],
    });
    listeners.onErrorOccurred!({ id: 2 } as Electron.OnErrorOccurredListenerDetails);

    // 3. Preserved requests (Clerk) and redirect legs whose Origin is not stripped are untouched.
    runBeforeSend({
      id: 3,
      url: "https://remote.example.com/start",
      method: "GET",
      requestHeaders: { Origin: "t3code://app" },
    });
    // Redirect to Clerk preserves Origin and clears tracking for id 3.
    const redirectSend = runBeforeSend({
      id: 3,
      url: "https://clerk.t3.codes/v1/client",
      method: "GET",
      requestHeaders: { Origin: "t3code://app" },
    });
    assert.deepEqual(redirectSend, {});
    assert.deepEqual(
      runHeadersReceived(3, "https://clerk.t3.codes/v1/client", {
        "access-control-allow-origin": ["https://clerk.t3.codes"],
      }),
      {},
    );

    // 4. WebSocket upgrades are stripped on send but not tracked for HTTP CORS response rewriting.
    const wsSend = runBeforeSend({
      id: 4,
      url: "wss://t3.note.lferraz.dev/ws",
      method: "GET",
      requestHeaders: { Origin: "t3code://app", Upgrade: "websocket" },
    });
    assert.deepEqual(wsSend.requestHeaders, { Upgrade: "websocket" });
    assert.deepEqual(runHeadersReceived(4, "wss://t3.note.lferraz.dev/ws", {}), {});

    // 5. Detach unregisters every webRequest listener.
    detach();
    assert.isNull(listeners.onBeforeSend);
    assert.isNull(listeners.onHeadersReceived);
    assert.isNull(listeners.onCompleted);
    assert.isNull(listeners.onErrorOccurred);
  });
});
