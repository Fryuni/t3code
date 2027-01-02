import * as NetAddress from "effect/net/NetAddress";
import * as Result from "effect/Result";
import type * as Electron from "electron";

// `*://` matches only http and https, so WebSocket schemes are listed separately.
const REMOTE_HTTP_URL_PATTERNS = ["http://*/*", "https://*/*"];
const REMOTE_REQUEST_URL_PATTERNS = [...REMOTE_HTTP_URL_PATTERNS, "ws://*/*", "wss://*/*"];

export interface MainWindowRequestHeaderPolicy {
  readonly desktopOrigin: string;
  readonly mainWebContentsId: number;
  readonly appVersion: string;
  readonly clerkFrontendApiHostname?: string | undefined;
  readonly devServerOrigin?: string | undefined;
  readonly isDevelopment: boolean;
}

export interface MainWindowRequestHeaderDetails {
  readonly url: string;
  readonly webContentsId?: number | undefined;
  readonly frame?: { readonly parent: unknown } | null | undefined;
  readonly requestHeaders: Record<string, string>;
}

export interface StrippedDesktopOriginRequest {
  readonly accessControlRequestMethod?: string | undefined;
  readonly accessControlRequestHeaders?: string | undefined;
}

function normalizeHostname(hostname: string): string {
  return hostname
    .toLowerCase()
    .replace(/^\[(.*)\]$/, "$1")
    .replace(/\.$/, "");
}

function isLoopbackHostname(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    Result.match(NetAddress.ipFromString(hostname), {
      onSuccess: NetAddress.isLoopback,
      onFailure: () => false,
    })
  );
}

function toHttpOrigin(url: URL): string {
  if (url.protocol === "ws:") {
    return `http://${url.host}`;
  }
  if (url.protocol === "wss:") {
    return `https://${url.host}`;
  }
  return url.origin;
}

function isSubframe(details: MainWindowRequestHeaderDetails): boolean {
  try {
    return details.frame != null && details.frame.parent !== null;
  } catch {
    return true;
  }
}

function hasExactDesktopOriginHeader(
  requestHeaders: Record<string, string>,
  desktopOrigin: string,
): boolean {
  let matched = false;
  for (const [name, value] of Object.entries(requestHeaders)) {
    if (name.toLowerCase() !== "origin") continue;
    if (value !== desktopOrigin) return false;
    matched = true;
  }
  return matched;
}

function isClerkFrontendApiHostname(policy: MainWindowRequestHeaderPolicy, url: URL): boolean {
  return (
    policy.clerkFrontendApiHostname !== undefined &&
    normalizeHostname(url.hostname) === normalizeHostname(policy.clerkFrontendApiHostname)
  );
}

// Clerk names a session after this header. Same format as @clerk/electron's `userAgent` option, which
// would also change the app-wide fallback that preview sessions derive their Chrome User-Agent from.
function withClerkUserAgent(
  requestHeaders: Record<string, string>,
  appVersion: string,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(requestHeaders).map(([name, value]) => [
      name,
      name.toLowerCase() === "user-agent"
        ? value.replace(/^(Mozilla\/5\.0 \([^)]*\)) .*$/, `$1 Gecko/20100101 T3Code/${appVersion}`)
        : value,
    ]),
  );
}

function shouldPreserveOriginHeader(policy: MainWindowRequestHeaderPolicy, url: URL): boolean {
  if (!policy.isDevelopment) return false;
  if (policy.devServerOrigin !== undefined && toHttpOrigin(url) === policy.devServerOrigin) {
    return true;
  }
  return isLoopbackHostname(normalizeHostname(url.hostname));
}

/**
 * Strips Electron's synthetic `Origin` (`t3code://app`) and `Sec-Fetch-*` headers on outbound
 * main-window requests so origin-checking reverse proxies treat Desktop like native T3 clients.
 * Requests to Clerk keep both and name T3 Code in `User-Agent`.
 */
export function rewriteMainWindowRequestHeaders(
  policy: MainWindowRequestHeaderPolicy,
  details: MainWindowRequestHeaderDetails,
): Record<string, string> | undefined {
  if (details.webContentsId !== policy.mainWebContentsId) return undefined;
  if (isSubframe(details)) return undefined;

  const parsedUrl = URL.parse(details.url);
  if (parsedUrl === null) return undefined;

  if (isClerkFrontendApiHostname(policy, parsedUrl)) {
    return withClerkUserAgent(details.requestHeaders, policy.appVersion);
  }

  if (!hasExactDesktopOriginHeader(details.requestHeaders, policy.desktopOrigin)) {
    return undefined;
  }
  if (shouldPreserveOriginHeader(policy, parsedUrl)) {
    return undefined;
  }

  const nextHeaders: Record<string, string> = {};
  for (const [name, value] of Object.entries(details.requestHeaders)) {
    const lowerName = name.toLowerCase();
    if (lowerName === "origin" || lowerName.startsWith("sec-fetch-")) continue;
    nextHeaders[name] = value;
  }
  return nextHeaders;
}

function getRequestHeaderValue(
  requestHeaders: Record<string, string>,
  lowerName: string,
): string | undefined {
  for (const [name, value] of Object.entries(requestHeaders)) {
    if (name.toLowerCase() === lowerName) return value;
  }
  return undefined;
}

function mergeHeaderTokens(values: readonly string[]): string {
  const tokens = new Map<string, string>();
  for (const raw of values) {
    for (const part of raw.split(",")) {
      const token = part.trim();
      const key = token.toLowerCase();
      if (token && !tokens.has(key)) tokens.set(key, token);
    }
  }
  return [...tokens.values()].join(", ");
}

/**
 * Reconciles CORS response headers for HTTP requests whose `Origin` header we stripped on send.
 * Proxies that echo `$http_origin` or omit CORS headers on originless requests would otherwise
 * fail Chromium's CORS check against `desktopOrigin`.
 */
export function reconcileStrippedOriginResponseHeaders(
  policy: Pick<MainWindowRequestHeaderPolicy, "desktopOrigin">,
  strippedRequest: StrippedDesktopOriginRequest,
  responseHeaders: Record<string, string[]> | undefined,
): Record<string, string[]> | undefined {
  if (responseHeaders === undefined) return undefined;

  const nextHeaders = { ...responseHeaders };
  const replace = (name: string, value: string, merge = false) => {
    const lowerName = name.toLowerCase();
    const keys = Object.keys(responseHeaders).filter((key) => key.toLowerCase() === lowerName);
    const result = merge
      ? mergeHeaderTokens([...keys.flatMap((key) => responseHeaders[key] ?? []), value])
      : value;
    if (merge && !result) return;
    for (const key of keys) delete nextHeaders[key];
    nextHeaders[name] = [result];
  };
  replace("Access-Control-Allow-Origin", policy.desktopOrigin);
  replace("Access-Control-Allow-Credentials", "true");
  const { accessControlRequestMethod, accessControlRequestHeaders } = strippedRequest;
  if (accessControlRequestMethod !== undefined) {
    replace("Access-Control-Allow-Methods", accessControlRequestMethod, true);
  }
  if (accessControlRequestHeaders !== undefined) {
    replace("Access-Control-Allow-Headers", accessControlRequestHeaders, true);
  }
  return nextHeaders;
}

export function installMainWindowRemoteRequestHeaderPolicy(
  session: Pick<Electron.Session, "webRequest">,
  policy: MainWindowRequestHeaderPolicy,
): () => void {
  const strippedRequests = new Map<number, StrippedDesktopOriginRequest>();

  session.webRequest.onBeforeSendHeaders(
    { urls: REMOTE_REQUEST_URL_PATTERNS },
    (details, callback) => {
      const requestHeaders = rewriteMainWindowRequestHeaders(policy, details);
      if (requestHeaders === undefined) {
        strippedRequests.delete(details.id);
        callback({});
        return;
      }

      const parsedUrl = URL.parse(details.url);
      if (
        (parsedUrl?.protocol === "http:" || parsedUrl?.protocol === "https:") &&
        !isClerkFrontendApiHostname(policy, parsedUrl)
      ) {
        const accessControlRequestMethod =
          details.method.toUpperCase() === "OPTIONS"
            ? getRequestHeaderValue(details.requestHeaders, "access-control-request-method")
            : undefined;
        const accessControlRequestHeaders =
          accessControlRequestMethod !== undefined
            ? getRequestHeaderValue(details.requestHeaders, "access-control-request-headers")
            : undefined;
        strippedRequests.set(details.id, {
          accessControlRequestMethod,
          accessControlRequestHeaders,
        });
      } else {
        strippedRequests.delete(details.id);
      }
      callback({ requestHeaders });
    },
  );

  session.webRequest.onHeadersReceived({ urls: REMOTE_HTTP_URL_PATTERNS }, (details, callback) => {
    const strippedRequest = strippedRequests.get(details.id);
    if (strippedRequest === undefined) {
      callback({});
      return;
    }
    const responseHeaders = reconcileStrippedOriginResponseHeaders(
      policy,
      strippedRequest,
      details.responseHeaders,
    );
    callback(responseHeaders === undefined ? {} : { responseHeaders });
  });

  session.webRequest.onCompleted({ urls: REMOTE_HTTP_URL_PATTERNS }, (details) => {
    strippedRequests.delete(details.id);
  });

  session.webRequest.onErrorOccurred({ urls: REMOTE_HTTP_URL_PATTERNS }, (details) => {
    strippedRequests.delete(details.id);
  });

  return () => {
    strippedRequests.clear();
    session.webRequest.onBeforeSendHeaders(null);
    session.webRequest.onHeadersReceived(null);
    session.webRequest.onCompleted(null);
    session.webRequest.onErrorOccurred(null);
  };
}
