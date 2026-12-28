import { isSshRemoteUrl, normalizeSourceControlRepository } from "@t3tools/shared/sourceControl";
import { repositoryPathFromRemoteUrl } from "@t3tools/source-control-core/server/SourceControlProvider";
import type { ChangeRequestLink } from "@t3tools/source-control-core/shared/definition";
import type { OrchestrationProjectShell } from "@t3tools/contracts/orchestrationProject";
import type { OrchestrationV2ThreadShell } from "@t3tools/contracts/orchestrationV2";
import type { PullRequestRef, PullRequestSummary } from "@t3tools/contracts/pullRequest";
import type { SourceControlProviderKind } from "@t3tools/contracts/sourceControl";
import { canonicalizeGitCafePullRequestUrl } from "@t3tools/source-control-definitions/registry";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { sourceControlDefinitions } from "../sourceControl/sourceControlDefinitions.ts";
import {
  normalizeThreadPullRequestKey,
  threadPullRequestsOf,
} from "../sourceControl/threadPullRequests.ts";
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
    return "Pass url, or number and repository (default: this project's).";
  }
}

export class PullRequestBranchHasNoneError extends Schema.TaggedError<PullRequestBranchHasNoneError>()(
  "PullRequestBranchHasNoneError",
  {},
) {
  override get message(): string {
    return "This thread's branch has no known PR. Pass number, or open one with pull_request_create.";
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
  const ownRepository = identity && sourceControlDefinitions.repositorySelector(identity);
  // `onProjectHost` compares names only, and another port is another server.
  const requestedHost = URL.parse(`https://${reference.host}`);
  const namesOtherPort =
    onProjectHost &&
    requestedHost !== null &&
    requestedHost.port !== "" &&
    requestedHost.host !== URL.parse(`https://${projectHost.host}`)?.host;
  const namesOwnRepository =
    identity != null &&
    ownRepository != null &&
    onProjectHost &&
    !namesOtherPort &&
    normalizeSourceControlRepository(ownRepository, projectHost.kind) === repository;
  const url =
    definition?.changeRequestUrl({
      host,
      repository,
      number,
      // Only the web URL's origin applies, as `repository` need not be the project's; it
      // knows the scheme an SSH remote cannot say.
      remoteUrl: identity?.webUrl ?? identity?.locator.remoteUrl,
      // Only this names a path the server is mounted below when the remote is SSH.
      ...(namesOwnRepository ? { webUrl: identity.webUrl } : {}),
    }) ?? null;
  if (url === null) {
    // A known forge returns no URL when the repository is not in its shape.
    return yield* definition === null || definition.kind === "unknown"
      ? new PullRequestUrlUnavailableError({})
      : new PullRequestRepositoryInvalidError({});
  }
  // The hostname alone may not say which forge's spelling this is, but the project's forge does.
  const key =
    definition?.canonicalRepositoryKey?.(`${host}/${repository}`, true) ?? `${host}/${repository}`;
  const separator = key.indexOf("/");
  return {
    ...normalizeThreadPullRequestKey({
      host: key.slice(0, separator),
      repository: key.slice(separator + 1),
      number,
      url,
    }),
    url: canonicalizeGitCafePullRequestUrl(url),
  } satisfies ResolvedTarget;
});

/** Whether a call names a pull request, even incompletely. One that does never gets a default. */
export const namesPullRequest = (input: PullRequestTarget) =>
  input.url !== undefined ||
  input.repository !== undefined ||
  input.number !== undefined ||
  input.host !== undefined;

/** The PR of the thread's branch, for a call that names none. */
export const resolveBranchTarget = Effect.fn("PullRequestsToolkit.resolveBranchTarget")(function* <
  E,
>(
  thread: OrchestrationV2ThreadShell,
  project: OrchestrationProjectShell | undefined,
  readSummary: (ref: PullRequestRef) => Effect.Effect<PullRequestSummary, E>,
) {
  // Status sync sets branchPullRequest later, so a PR this thread just opened counts too,
  // unless it is another branch's.
  const opened =
    thread.branchPullRequest == null
      ? threadPullRequestsOf(thread).findLast(
          (link) =>
            link.source === "created" &&
            (link.snapshot === null || link.snapshot.headBranch === thread.branch),
        )
      : undefined;
  const known = thread.branchPullRequest ?? opened;
  if (known === undefined) return yield* new PullRequestBranchHasNoneError();
  // Its own URL names its host, which a project without a recognised remote cannot.
  const target = yield* resolveTarget(
    { url: known.url, repository: known.repository, number: known.number },
    project,
  );
  if (opened !== undefined && opened.snapshot === null) {
    // Not synced yet, so only the host knows which branch it was opened from.
    const summary = yield* readSummary({
      projectId: thread.projectId,
      host: target.host,
      repository: target.repository,
      number: target.number,
    });
    if (summary.headBranch !== thread.branch) return yield* new PullRequestBranchHasNoneError();
  }
  return target;
});
