import { isLocalLoopbackHost } from "@t3tools/shared/hostClassification";
import * as Option from "effect/Option";
import * as HttpServerRequest from "effect/http/HttpServerRequest";

/**
 * `HttpServerRequest.toURL` that honors `X-Forwarded-Proto: https`. Effect 4.1
 * stopped reading it, but TLS-terminating proxies in front of the server
 * (Tailscale Serve, tunnels) rely on it for OAuth, DPoP and pairing URLs.
 */
export const requestUrl = (request: HttpServerRequest.HttpServerRequest): Option.Option<URL> =>
  HttpServerRequest.toURL(
    request.headers["x-forwarded-proto"] === "https" && request.protocol !== "https"
      ? request.modify({ protocol: "https" })
      : request,
  );

const effectivePort = (url: URL): string => url.port || (url.protocol === "https:" ? "443" : "80");

/**
 * Resolves the client-facing origin: substitutes `--public-url` when a proxy
 * rewrites `Host` to loopback or drops `X-Forwarded-Proto`, keeping other origins intact.
 */
export const requestOrigin = (
  request: HttpServerRequest.HttpServerRequest,
  publicUrl?: URL | undefined,
): Option.Option<string> =>
  Option.match(requestUrl(request), {
    onNone: () => Option.fromUndefinedOr(publicUrl?.origin),
    onSome: (url) => {
      if (
        publicUrl !== undefined &&
        (isLocalLoopbackHost(url.hostname) ||
          (url.hostname === publicUrl.hostname &&
            (url.protocol === "http:" ||
              (publicUrl.protocol === "https:" && publicUrl.port !== "")) &&
            (url.port === "" || url.port === effectivePort(publicUrl))))
      ) {
        return Option.some(publicUrl.origin);
      }
      return Option.some(url.origin);
    },
  });
