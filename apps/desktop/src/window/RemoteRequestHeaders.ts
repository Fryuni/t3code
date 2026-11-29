import * as NetAddress from "effect/net/NetAddress";
import * as Result from "effect/Result";
import type * as Electron from "electron";

// `*://` matches only http and https, so WebSocket schemes are listed separately.
const REMOTE_REQUEST_URL_PATTERNS = ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"];
const REMOTE_HTTP_URL_PATTERNS = ["http://*/*", "https://*/*"];

export interface MainWindowRequestHeaderPolicy {
  readonly desktopOrigin: string;
  readonly mainWebContentsId: number;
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

function shouldPreserveOriginHeader(policy: MainWindowRequestHeaderPolicy, url: URL): boolean {
  const hostname = normalizeHostname(url.hostname);
  if (
    policy.clerkFrontendApiHostname !== undefined &&
    hostname === normalizeHostname(policy.clerkFrontendApiHostname)
  ) {
    return true;
  }
  if (!policy.isDevelopment) return false;
  if (policy.devServerOrigin !== undefined && toHttpOrigin(url) === policy.devServerOrigin) {
    return true;
  }
  return isLoopbackHostname(hostname);
}

/**
 * Strips Electron's synthetic `Origin` (`t3code://app`) and `Sec-Fetch-*` headers on outbound
 * main-window requests so origin-checking reverse proxies treat Desktop like native T3 clients.
 */
export function stripDesktopOriginHeaders(
  policy: MainWindowRequestHeaderPolicy,
  details: MainWindowRequestHeaderDetails,
): Record<string, string> | undefined {
  if (details.webContentsId !== policy.mainWebContentsId) return undefined;
  if (isSubframe(details)) return undefined;
  if (!hasExactDesktopOriginHeader(details.requestHeaders, policy.desktopOrigin)) {
    return undefined;
  }

  const parsedUrl = URL.parse(details.url);
  if (parsedUrl === null || shouldPreserveOriginHeader(policy, parsedUrl)) {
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

function isHttpProtocol(protocol: string): boolean {
  return protocol === "http:" || protocol === "https:";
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

function getResponseHeaderValues(headers: Record<string, string[]>, lowerName: string): string[] {
  const values: string[] = [];
  for (const [name, entry] of Object.entries(headers)) {
    if (name.toLowerCase() === lowerName) {
      values.push(...entry);
    }
  }
  return values;
}

function setResponseHeader(
  headers: Record<string, string[]>,
  name: string,
  values: string[],
): Record<string, string[]> {
  const lowerName = name.toLowerCase();
  const nextHeaders: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lowerName) continue;
    nextHeaders[key] = value;
  }
  nextHeaders[name] = values;
  return nextHeaders;
}

function mergeHeaderTokens(existingValues: readonly string[], requested: string): string {
  const tokens: string[] = [];
  const seen = new Set<string>();
  const addTokens = (raw: string) => {
    for (const part of raw.split(",")) {
      const token = part.trim();
      if (token.length === 0) continue;
      const key = token.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      tokens.push(token);
    }
  };
  for (const value of existingValues) {
    addTokens(value);
  }
  addTokens(requested);
  return tokens.join(", ");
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

  let nextHeaders = setResponseHeader(responseHeaders, "Access-Control-Allow-Origin", [
    policy.desktopOrigin,
  ]);
  nextHeaders = setResponseHeader(nextHeaders, "Access-Control-Allow-Credentials", ["true"]);

  if (strippedRequest.accessControlRequestMethod !== undefined) {
    const mergedMethods = mergeHeaderTokens(
      getResponseHeaderValues(nextHeaders, "access-control-allow-methods"),
      strippedRequest.accessControlRequestMethod,
    );
    if (mergedMethods.length > 0) {
      nextHeaders = setResponseHeader(nextHeaders, "Access-Control-Allow-Methods", [mergedMethods]);
    }
  }

  if (strippedRequest.accessControlRequestHeaders !== undefined) {
    const mergedHeaders = mergeHeaderTokens(
      getResponseHeaderValues(nextHeaders, "access-control-allow-headers"),
      strippedRequest.accessControlRequestHeaders,
    );
    if (mergedHeaders.length > 0) {
      nextHeaders = setResponseHeader(nextHeaders, "Access-Control-Allow-Headers", [mergedHeaders]);
    }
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
      const requestHeaders = stripDesktopOriginHeaders(policy, details);
      if (requestHeaders === undefined) {
        strippedRequests.delete(details.id);
        callback({});
        return;
      }

      const parsedUrl = URL.parse(details.url);
      if (parsedUrl !== null && isHttpProtocol(parsedUrl.protocol)) {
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
