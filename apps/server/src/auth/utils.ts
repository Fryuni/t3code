import type {
  AuthClientMetadata,
  AuthClientMetadataDeviceType,
  AuthClientPresentationMetadata,
} from "@t3tools/contracts/auth";
import type * as HttpServerRequest from "effect/http/HttpServerRequest";
// oxlint-disable-next-line effecttsgo/node-builtin-import -- Effect's Digest is effectful; the cookie name stays a plain function.
import * as NodeCrypto from "node:crypto";
import * as NodeNet from "node:net";
import {
  isPrivateNetworkHost,
  isSharedAddressSpaceHost,
  isTailnetHost,
  normalizeHostname,
} from "@t3tools/shared/hostClassification";
import * as Mac from "effect/crypto/Mac";
import * as Base64Url from "effect/encoding/Base64Url";
import * as Result from "effect/Result";

const SESSION_COOKIE_NAME = "t3_session";

/** Cookies span ports; use separate names for servers sharing a hostname.
 * A loopback listener behind `--public-url` counts as remote: browsers see only the
 * proxy origin, and the port behind it can move on restart. */
export function resolveSessionCookieName(input: {
  readonly mode: "web" | "desktop";
  readonly port: number;
  readonly host: string | undefined;
  readonly publicUrl: URL | undefined;
  readonly instanceKey: string;
  readonly environmentId: string;
  readonly development: boolean;
}): string {
  const remoteReachable = !input.development && isRemoteReachableServer(input);

  // Desktop keys on the port because local instances share 127.0.0.1, but a proxied desktop's
  // proxy origin outlives the port DesktopApp's upward scan picked. Its environment identity
  // separates local instances too, so only this combination leaves the port scheme.
  const proxiedDesktop =
    input.mode === "desktop" &&
    remoteReachable &&
    input.publicUrl !== undefined &&
    isRemoteReachableHost(input.publicUrl.hostname);

  if (input.mode === "desktop" && !proxiedDesktop) {
    return `${SESSION_COOKIE_NAME}_${input.port}`;
  }
  const instanceHash = NodeCrypto.createHash("sha256")
    .update(remoteReachable ? input.environmentId : input.instanceKey)
    .digest("hex")
    .slice(0, 12);

  if (remoteReachable) {
    return `${SESSION_COOKIE_NAME}_${instanceHash}`;
  }

  return `${SESSION_COOKIE_NAME}_${input.port}_${instanceHash}`;
}

export function resolveLegacySessionCookieName(input: {
  readonly mode: "web" | "desktop";
  readonly host: string | undefined;
  readonly publicUrl: URL | undefined;
  readonly development: boolean;
}): string | undefined {
  return input.mode === "web" && !input.development && isRemoteReachableServer(input)
    ? SESSION_COOKIE_NAME
    : undefined;
}

/**
 * The loopback address a server given `host` listens on, or undefined when it may listen beyond
 * this machine. Unset means 127.0.0.1. Only a loopback literal or `localhost` counts: Node listens
 * on every interface for an empty host, and any other name resolves through DNS.
 */
export function loopbackBindAddress(host: string | undefined): string | undefined {
  if (host === undefined) return "127.0.0.1";
  const address = normalizeHostname(host);
  if (address === "localhost") return "127.0.0.1";
  return (NodeNet.isIPv4(address) && address.startsWith("127.")) || address === "::1"
    ? address
    : undefined;
}

export const isRemoteReachableHost = (host: string | undefined): boolean =>
  loopbackBindAddress(host) === undefined;

/**
 * A server is reachable from other machines when it binds a non-loopback
 * interface *or* advertises an external origin that some other process routes
 * to it. Callers that only look at the bind address misclassify a loopback
 * listener sitting behind a reverse proxy.
 */
export function isRemoteReachableServer(input: {
  readonly host: string | undefined;
  readonly publicUrl?: URL | undefined;
}): boolean {
  return (
    isRemoteReachableHost(input.host) ||
    (input.publicUrl !== undefined && isRemoteReachableHost(input.publicUrl.hostname))
  );
}

export function base64UrlEncode(input: string | Uint8Array): string {
  return typeof input === "string"
    ? Base64Url.encode(new TextEncoder().encode(input))
    : Base64Url.encode(input);
}

export function base64UrlDecodeUtf8(input: string): string {
  return Result.getOrThrow(Base64Url.decodeString(input));
}

export function timingSafeEqualBase64Url(left: string, right: string): boolean {
  const leftBytes = Base64Url.decode(left);
  const rightBytes = Base64Url.decode(right);
  return (
    Result.isSuccess(leftBytes) &&
    Result.isSuccess(rightBytes) &&
    Base64Url.encode(leftBytes.success) === left &&
    Base64Url.encode(rightBytes.success) === right &&
    Mac.timingSafeEqual(leftBytes.success, rightBytes.success)
  );
}

function normalizeNonEmptyString(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeIpAddress(value: string | null | undefined): string | undefined {
  const normalized = normalizeNonEmptyString(value);
  if (!normalized) {
    return undefined;
  }
  return normalized.startsWith("::ffff:") ? normalized.slice("::ffff:".length) : normalized;
}

function inferDeviceType(userAgent: string | undefined): AuthClientMetadataDeviceType {
  if (!userAgent) {
    return "unknown";
  }

  const normalized = userAgent.toLowerCase();
  if (/bot|crawler|spider|slurp|curl|wget/.test(normalized)) {
    return "bot";
  }
  if (/ipad|tablet/.test(normalized)) {
    return "tablet";
  }
  if (/iphone|android.+mobile|mobile/.test(normalized)) {
    return "mobile";
  }
  return "desktop";
}

function inferBrowser(userAgent: string | undefined): string | undefined {
  if (!userAgent) {
    return undefined;
  }
  const normalized = userAgent.toLowerCase();
  if (/edg(?:e|a|ios)?\//.test(normalized)) return "Edge";
  if (/opr\/|opios\//.test(normalized)) return "Opera";
  if (/firefox\/|fxios\//.test(normalized)) return "Firefox";
  if (/electron\//.test(normalized)) return "Electron";
  if (/chrome\//.test(normalized) || /crios\//.test(normalized)) return "Chrome";
  if (/safari\//.test(normalized) && !/chrome\//.test(normalized)) return "Safari";
  return undefined;
}

function inferOs(userAgent: string | undefined): string | undefined {
  if (!userAgent) {
    return undefined;
  }
  const normalized = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(normalized)) return "iOS";
  if (/android/.test(normalized)) return "Android";
  if (/mac os x|macintosh/.test(normalized)) return "macOS";
  if (/windows nt/.test(normalized)) return "Windows";
  if (/linux/.test(normalized)) return "Linux";
  return undefined;
}

function readRemoteAddressFromSource(source: unknown): string | undefined {
  if (!source || typeof source !== "object") {
    return undefined;
  }

  const candidate = source as {
    readonly remoteAddress?: string | null;
    readonly socket?: {
      readonly remoteAddress?: string | null;
    };
  };

  return normalizeIpAddress(candidate.socket?.remoteAddress ?? candidate.remoteAddress);
}

const isLoopbackIpAddress = (address: string): boolean =>
  (NodeNet.isIPv4(address) && address.startsWith("127.")) || address === "::1";

// A loopback peer is a local reverse proxy (Tailscale Serve); trust only the entry it appended.
function resolveClientIpAddress(request: HttpServerRequest.HttpServerRequest): string | undefined {
  const peer = readRemoteAddressFromSource(request.source);
  if (!peer || !isLoopbackIpAddress(peer)) {
    return peer;
  }
  const forwarded = normalizeIpAddress(request.headers["x-forwarded-for"]?.split(",").at(-1));
  return forwarded && NodeNet.isIP(forwarded) !== 0 ? forwarded : peer;
}

function isForwarded(request: HttpServerRequest.HttpServerRequest): boolean {
  return (
    request.headers["x-forwarded-for"] !== undefined || request.headers["forwarded"] !== undefined
  );
}

export function isDirectRouteRequest(request: HttpServerRequest.HttpServerRequest): boolean {
  // Cloudflare tunnels can look like loopback even with no forwarded address.
  if (request.headers["cf-ray"] !== undefined) return false;
  const address = resolveClientIpAddress(request);
  if (address === undefined || NodeNet.isIP(address) === 0) return false;
  // A proxy can carry public traffic even on loopback. Tailscale Serve forwards a tailnet IP.
  if (isForwarded(request)) {
    return isTailnetHost(address) || isSharedAddressSpaceHost(address);
  }
  return isPrivateNetworkHost(address);
}

/**
 * Whether the peer itself has a Tailscale address and nothing forwarded the request. The client
 * is then on a direct Tailscale route whatever host name it dialed, such as a short MagicDNS name.
 */
export function isTailscalePeerRequest(request: HttpServerRequest.HttpServerRequest): boolean {
  const peer = readRemoteAddressFromSource(request.source);
  return (
    peer !== undefined &&
    (isTailnetHost(peer) || isSharedAddressSpaceHost(peer)) &&
    !isForwarded(request)
  );
}

export function deriveAuthClientMetadata(input: {
  readonly request: HttpServerRequest.HttpServerRequest;
  readonly presented?: AuthClientPresentationMetadata;
}): AuthClientMetadata {
  const userAgent = normalizeNonEmptyString(input.request.headers["user-agent"]);
  const ipAddress = resolveClientIpAddress(input.request);
  const os = input.presented?.os ?? inferOs(userAgent);
  const browser = inferBrowser(userAgent);
  return {
    ...(input.presented?.label ? { label: input.presented.label } : {}),
    ...(ipAddress ? { ipAddress } : {}),
    ...(userAgent ? { userAgent } : {}),
    deviceType: input.presented?.deviceType ?? inferDeviceType(userAgent),
    ...(os ? { os } : {}),
    ...(browser ? { browser } : {}),
  };
}
