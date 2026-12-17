import type { OrchestrationProjectShell, SourceControlProviderKind } from "@t3tools/contracts";
import { isSshRemoteUrl, normalizeSourceControlRepository } from "@t3tools/shared/sourceControl";
import { repositoryPathFromRemoteUrl } from "@t3tools/source-control-core/server/SourceControlProvider";
import type { ChangeRequestLink } from "@t3tools/source-control-core/shared/definition";
import { canonicalizeGitCafePullRequestUrl } from "@t3tools/source-control-definitions/registry";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { sourceControlDefinitions } from "../sourceControl/sourceControlDefinitions.ts";
import { normalizeThreadPullRequestKey } from "../sourceControl/threadPullRequests.ts";
import { pullRequestSyncKey } from "./pullRequestSyncKey.ts";

export interface PullRequestTarget {
  readonly url?: string | undefined;
  readonly repository?: string | undefined;
  readonly number?: number | undefined;
  readonly host?: string | undefined;
}

export class PullRequestUrlInvalidError extends Schema.TaggedError<PullRequestUrlInvalidError>()(
  "PullRequestUrlInvalidError",
  {},
) {
  override get message(): string {
    return "This is not a recognised pull request URL. For other HTTP(S) URLs, also pass repository and number.";
  }
}

export class PullRequestTargetIncompleteError extends Schema.TaggedError<PullRequestTargetIncompleteError>()(
  "PullRequestTargetIncompleteError",
  {},
) {
  override get message(): string {
    return "Pass either url, or both repository and number.";
  }
}

export class PullRequestHostRequiredError extends Schema.TaggedError<PullRequestHostRequiredError>()(
  "PullRequestHostRequiredError",
  {},
) {
  override get message(): string {
    return "This thread's project has no recognised remote. Pass host or url.";
  }
}

export class PullRequestUrlUnavailableError extends Schema.TaggedError<PullRequestUrlUnavailableError>()(
  "PullRequestUrlUnavailableError",
  {},
) {
  override get message(): string {
    return "This thread's project is on a host with no known pull request URL shape. Pass url.";
  }
}

export class PullRequestRepositoryInvalidError extends Schema.TaggedError<PullRequestRepositoryInvalidError>()(
  "PullRequestRepositoryInvalidError",
  {},
) {
  override get message(): string {
    return "Pass repository as owner/repo, without the host.";
  }
}

export type PullRequestTargetError =
  | PullRequestUrlInvalidError
  | PullRequestTargetIncompleteError
  | PullRequestHostRequiredError
  | PullRequestUrlUnavailableError
  | PullRequestRepositoryInvalidError;

export interface ResolvedTarget {
  readonly host: string;
  readonly repository: string;
  readonly number: number;
  readonly url: string;
}

function projectHostAndProvider(project: OrchestrationProjectShell | undefined): {
  readonly host: string | null;
  readonly kind: SourceControlProviderKind | null;
} {
  const identity = project?.repositoryIdentity;
  const kind = identity?.provider ?? null;
  if (!identity || kind === null) return { host: null, kind: null };
  return {
    host: sourceControlDefinitions.changeRequestHost(identity, kind),
    kind,
  };
}

/**
 * The project's repository when a link names it on its SSH clone host instead of its web host.
 * The clone host is what an agent reads from `git remote`, and a URL built from it can differ
 * from the web host (a private-network alias, an `insteadOf` rewrite) and resolve to nothing.
 */
function projectRepositoryOnCloneHost(
  link: Pick<ChangeRequestLink, "host" | "repository" | "authority">,
  project: OrchestrationProjectShell | undefined,
): string | null {
  const identity = project?.repositoryIdentity;
  const { host, kind } = projectHostAndProvider(project);
  if (!identity || host === null || !isSshRemoteUrl(identity.locator.remoteUrl)) return null;
  const cloneBaseUrl = sourceControlDefinitions.recognizeRemote(
    identity.locator.remoteUrl,
  )?.baseUrl;
  const clonePath = repositoryPathFromRemoteUrl(identity.locator.remoteUrl);
  if (
    cloneBaseUrl === undefined ||
    clonePath === null ||
    URL.parse(cloneBaseUrl)?.hostname !== link.host ||
    // Only a known web URL says which port the web host is on; without one, `host` is the
    // canonical hostname and only hostnames compare.
    (identity.webUrl !== undefined && /^https?:\/\//iu.test(identity.webUrl)
      ? (link.authority ?? link.host) === host
      : URL.parse(`https://${host}`)?.hostname === link.host) ||
    normalizeSourceControlRepository(clonePath, kind) !==
      normalizeSourceControlRepository(link.repository, kind)
  )
    return null;
  return sourceControlDefinitions.repositorySelector(identity);
}

// A known forge's change request URLs all parse, so anything else on its host is not one.
function hasKnownForge(host: string, project: OrchestrationProjectShell | undefined): boolean {
  if (sourceControlDefinitions.recognizeRemote(`https://${host}`)?.kind !== "unknown") return true;
  const projectHost = projectHostAndProvider(project);
  return projectHost.kind !== "unknown" && projectHost.host?.toLowerCase() === host;
}

export const resolveTarget = Effect.fn("PullRequestsToolkit.resolveTarget")(function* (
  input: PullRequestTarget,
  project: OrchestrationProjectShell | undefined,
) {
  let reference: Pick<PullRequestTarget, "host" | "repository" | "number"> = input;
  if (input.url !== undefined) {
    const parsed = sourceControlDefinitions.parseChangeRequestUrl(input.url)?.link;
    if (parsed === undefined) {
      const url = URL.parse(input.url);
      if (
        url === null ||
        (url.protocol !== "https:" && url.protocol !== "http:") ||
        hasKnownForge(url.host.toLowerCase(), project) ||
        input.repository === undefined ||
        input.number === undefined
      ) {
        return yield* new PullRequestUrlInvalidError({});
      }
      return {
        ...normalizeThreadPullRequestKey({
          host: url.host,
          repository: input.repository,
          number: input.number,
        }),
        url: input.url,
      } satisfies ResolvedTarget;
    }
    const repository = projectRepositoryOnCloneHost(parsed, project);
    if (repository === null) {
      return {
        ...normalizeThreadPullRequestKey(parsed),
        url: canonicalizeGitCafePullRequestUrl(input.url),
      } satisfies ResolvedTarget;
    }
    reference = { repository, number: parsed.number };
  }
  const { number } = reference;
  // A bare number names a PR in the project's own repository.
  const projectHost = projectHostAndProvider(project);
  const onProjectHost =
    reference.host === undefined ||
    projectHost.host === null ||
    (projectHost.kind === "forgejo"
      ? reference.host.toLowerCase() === projectHost.host
      : URL.parse(`https://${reference.host}`)?.hostname ===
        URL.parse(`https://${projectHost.host}`)?.hostname);
  const inputRepository =
    reference.repository ??
    (project?.repositoryIdentity != null && onProjectHost
      ? (sourceControlDefinitions.repositorySelector(project.repositoryIdentity) ?? undefined)
      : undefined);
  if (inputRepository === undefined || number === undefined) {
    return yield* new PullRequestTargetIncompleteError({});
  }
  // Azure DevOps tools name the project's repository by its bare name, which no URL can be built
  // from, so it is read as the project's full repository path.
  const own =
    project?.repositoryIdentity == null || inputRepository.includes("/")
      ? null
      : pullRequestSyncKey(
          {
            projectId: project.id,
            host: reference.host,
            repository: inputRepository,
            number,
          },
          project.repositoryIdentity,
        );
  const host = (own?.host ?? reference.host ?? projectHost.host)?.toLowerCase();
  if (host === undefined) {
    return yield* new PullRequestHostRequiredError({});
  }
  const repository = normalizeSourceControlRepository(
    own?.repository ?? inputRepository,
    host === projectHost.host ? projectHost.kind : undefined,
  );
  // Without a URL, a public forge host says what shape its change request URLs take;
  // any other host is taken to run the project's own forge.
  const recognizedKind = sourceControlDefinitions.recognizeRemote(`https://${host}`)?.kind;
  const kind =
    sourceControlDefinitions.findByPublicHost(host)?.kind ??
    (recognizedKind === "gitcafe" ? recognizedKind : projectHost.kind);
  const identity = project?.repositoryIdentity;
  const definition = kind === null ? null : sourceControlDefinitions.get(kind);
  const url =
    definition?.changeRequestUrl({
      host,
      repository,
      number,
      // Only the web URL's origin applies, as `repository` need not be the project's; it
      // knows the scheme an SSH remote cannot say.
      remoteUrl: identity?.webUrl ?? identity?.locator.remoteUrl,
    }) ?? null;
  if (url === null) {
    // A known forge returns no URL when the repository is not in its shape.
    return yield* definition === null || definition.kind === "unknown"
      ? new PullRequestUrlUnavailableError({})
      : new PullRequestRepositoryInvalidError({});
  }
  return {
    ...normalizeThreadPullRequestKey({ host, repository, number, url }),
    url: canonicalizeGitCafePullRequestUrl(url),
  } satisfies ResolvedTarget;
});
