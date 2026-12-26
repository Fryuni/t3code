import { canonicalRepositoryPath } from "./git.ts";

const SCP_SSH_REMOTE_PATTERN = /^[^-@/\\:\s][^/\\:\s]*@[^@:/]+:/;
// Git reads `host:path` as SSH too, leaving the user to ssh config. A single letter is a Windows
// drive and `::` names a remote helper.
const USERLESS_SCP_SSH_REMOTE_PATTERN =
  /^([^@:/\\\s-][^@:/\\\s]+):(?!:)\/?(?:[^/\s]| )+(?:\/+(?:[^/\s]| )+)*\/*$/u;

/** Null unless the remote is `host:path`, with no user. */
export function userlessScpRemoteHost(remoteUrl: string): string | null {
  return USERLESS_SCP_SSH_REMOTE_PATTERN.exec(remoteUrl.trim())?.[1] ?? null;
}

export function isSshRemoteUrl(remoteUrl: string): boolean {
  const trimmed = remoteUrl.trim();
  return (
    SCP_SSH_REMOTE_PATTERN.test(trimmed) ||
    trimmed.toLowerCase().startsWith("ssh://") ||
    userlessScpRemoteHost(trimmed) !== null
  );
}

/**
 * A repository path folded the way its host folds it. Forgejo folds owner and name only: a mount
 * path (`https://example.com/Forge`) belongs to the proxy, where case can tell instances apart.
 * Without a kind, or one that may still be Forgejo, only the last two segments fold.
 */
export function normalizeSourceControlRepository(repository: string, kind?: string | null): string {
  const path = repository.trim();
  if (kind != null && kind !== "unknown" && kind !== "forgejo")
    return canonicalRepositoryPath(path);
  const nameSeparator = path.lastIndexOf("/");
  const ownerStart = nameSeparator > 0 ? path.lastIndexOf("/", nameSeparator - 1) + 1 : 0;
  return path.slice(0, ownerStart) + canonicalRepositoryPath(path.slice(ownerStart));
}

/** The comparison form of a `host/repository` key: host folded, the path per its host's fold. */
export function foldRepositoryKey(key: string, kind?: string | null): string {
  const separator = key.indexOf("/");
  if (separator < 0) return key.toLowerCase();
  return `${key.slice(0, separator).toLowerCase()}/${normalizeSourceControlRepository(key.slice(separator + 1), kind)}`;
}
