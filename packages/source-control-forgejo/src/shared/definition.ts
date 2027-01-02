import { SourceControlProviderKind } from "@t3tools/contracts/sourceControl";
import { normalizeSourceControlRepository } from "@t3tools/shared/sourceControl";
import {
  buildCommitUrl,
  changeRequestUrlBelow,
  type ChangeRequestHostIdentity,
  type ChangeRequestProjectIdentity,
  defineSourceControl,
  isChangeRequestOnProjectHost,
  parseChangeRequestPath,
  parseIssuePath,
  parseCommitPath,
  repositoryUrlFromPagePath,
  projectChangeRequestHost,
  remoteWebOrigin,
} from "@t3tools/source-control-core/shared/definition";
import { icon } from "./icon.ts";

const CHECKOUT_COMMAND = /^(?:(?:fj|gt)\s+pr|tea\s+(?:pr|pulls?))\s+(?:checkout|co)\s+(.+)$/i;
const CHANGE_REQUEST_REFERENCE =
  /^https?:\/\/[^/\s]+\/(?:[^/\s]+\/)+[^/\s]+\/pulls\/(\d+)(?:[/?#].*)?$/i;

// Forgejo and Gitea run on any hostname, possibly mounted below a path.
const CHANGE_REQUEST_PATH = /^\/([^/]+(?:\/[^/]+)+)\/pulls\/(\d+)(?:\/|$)/u;
// Forgejo reserves `-` as a repository name, and GitLab ends a project path with `/-/commit/`.
const COMMIT_PATH =
  /^\/([^/]+(?:\/[^/]+)*\/(?!-\/)[^/]+)\/(?:commit|pulls\/\d+\/commits)\/([0-9a-f]+)\/?$/iu;
const ISSUE_PATH = /^\/([^/]+(?:\/[^/]+)+)\/issues\/(\d+)(?:\/|$)/u;
const REPOSITORY_PAGE_PATH = /^\/([^/]+(?:\/[^/]+)+?)\/src\/(?:branch|tag|commit)\/[^/]/u;
// These public servers have no mount path, so a repository is exactly two segments here.
const ROOT_MOUNTED_HOSTS = new Set(["codeberg.org", "gitea.com"]);
// An owner's own boards are at `/owner/-/projects`, which names no repository.
const ROOT_MOUNTED_PAGE_PATH =
  /^\/(?!(?:org|user|-)\/)([^/]+\/(?!-\/)[^/]+)\/(?:src|raw|media|blame|find|archive|rss|atom|search|commits?|graph|issues|pulls|compare|releases|tags|branches|labels|milestones?|activity|actions|projects|packages|forks|stars|watchers|settings|wiki)(?:\/|$)/u;
// The repository's own page, which a README heading's link opens with a fragment.
const REPOSITORY_HOME_PATH =
  /^\/(?!(?:explore|notifications|org|repo|user|-)\/)([^/]+\/[^/]+)\/?$/u;

const KIND = SourceControlProviderKind.make("forgejo");

function isForgejoHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "codeberg.org" ||
    host.split(".").includes("forgejo") ||
    host.split(".").includes("gitea")
  );
}

const changeRequestHeadRef = (number: number) => `refs/pull/${number}/head`;

const trimSlashes = (path: string) => path.replace(/^\/+|\/+$/g, "");

/** Everything above a repository path's owner/name segments: the instance's mount, if any. */
const mountOf = (path: string) => trimSlashes(path).split("/").slice(0, -2).join("/");

/** Forgejo folds owner and name, but a mount belongs to the proxy, so `/Forge` and `/forge` differ. */
function sameRepositoryPath(left: string, right: string): boolean {
  return (
    normalizeSourceControlRepository(trimSlashes(left), KIND) ===
    normalizeSourceControlRepository(trimSlashes(right), KIND)
  );
}

function httpUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** A server's identity includes its port: the resolved web URL names it best, an HTTP remote next. */
function changeRequestHost(identity: ChangeRequestHostIdentity): string {
  const known = httpUrl(identity?.webUrl) ?? httpUrl(identity?.locator?.remoteUrl);
  return known?.host.toLowerCase() ?? projectChangeRequestHost(identity, KIND);
}

/**
 * Whether a link is on the project's instance: its web authority and exact mount. With only an
 * SSH clone host, or a link without an authority, hostnames decide and the login resolves the rest.
 */
function isOnProjectInstance(
  identity: ChangeRequestProjectIdentity,
  link: Parameters<typeof isChangeRequestOnProjectHost>[2],
): boolean {
  const known = httpUrl(identity.webUrl) ?? httpUrl(identity.locator.remoteUrl);
  if (!known || link.authority === undefined) {
    return isChangeRequestOnProjectHost(changeRequestHost(identity), identity, link);
  }
  return (
    known.host.toLowerCase() === link.authority.toLowerCase() &&
    mountOf(known.pathname) === mountOf(link.repository)
  );
}

/** A server's identity includes its port, and a mount keeps its case, since either can tell two
 * instances on one host apart. */
function onInstance<Link extends object>(url: URL, route: RegExp, link: Link | null) {
  const path = route.exec(url.pathname)?.[1];
  return link === null || path === undefined
    ? null
    : {
        ...link,
        repository: normalizeSourceControlRepository(path, KIND),
        authority: url.host.toLowerCase(),
      };
}

export const definition = defineSourceControl({
  kind: KIND,
  label: "Forgejo",
  pickerLabel: "Forgejo / Gitea",
  icon,
  searchKeywords: ["gitea", "gt", "codeberg"],
  changeRequest: {
    shortLabel: "PR",
    shortLabelWithArticle: "a PR",
    singular: "pull request",
    plural: "pull requests",
  },
  repositoryPathHint: "owner/repo",
  // Codeberg is the public Forgejo; any other server is self-hosted.
  publicHost: "codeberg.org",
  publishDescription: "Your signed-in server",
  publishHost: (signedInHost) => signedInHost ?? "your server",
  newRepositoryOwner: (account) => (account ? { owner: account } : null),
  defaultCloneTransport: "https",
  // The server's resolved web URL wins; otherwise an HTTP remote on the same host names the
  // origin, which may carry a port. SSH remotes say nothing about the web origin.
  changeRequestUrl: ({ host, repository, number, remoteUrl, webUrl }) =>
    webUrl
      ? changeRequestUrlBelow(webUrl, `pulls/${number}`)
      : `${remoteWebOrigin(host, remoteUrl)}/${repository}/pulls/${number}`,
  parseChangeRequestUrl: (url) =>
    onInstance(url, CHANGE_REQUEST_PATH, parseChangeRequestPath(url, CHANGE_REQUEST_PATH)),
  // `/issues/` is too generic a path to believe from a host not named after Forgejo or Gitea,
  // unless a Forgejo project on that host vouches for it.
  parseIssueUrl: (url, known) =>
    known || isForgejoHost(url.hostname) ? parseIssuePath(url, ISSUE_PATH) : null,
  changeRequestUrlFromReferenceAutolink: () => null,
  commitUrl: (input) => buildCommitUrl(input, "commit"),
  parseCommitUrl: (url) => onInstance(url, COMMIT_PATH, parseCommitPath(url, COMMIT_PATH)),
  repositoryUrlFromPage: (url, known) => {
    // A mount path may itself contain `src/branch/`, so a `.git` path is always the clone URL.
    if (url.pathname.replace(/\/$/u, "").endsWith(".git")) return null;
    const route = ROOT_MOUNTED_HOSTS.has(url.hostname)
      ? ROOT_MOUNTED_PAGE_PATH
      : REPOSITORY_PAGE_PATH;
    const repositoryUrl =
      repositoryUrlFromPagePath(url, route) ??
      (known ? repositoryUrlFromPagePath(url, REPOSITORY_HOME_PATH) : null);
    // Elsewhere the same path is a GitLab project nested under groups named `src` and `branch`.
    return repositoryUrl === null || known ? repositoryUrl : url.href;
  },
  changeRequestActions: new Set([
    "merge",
    "ready",
    "draft",
    "close",
    "reopen",
    "update-branch",
    "enable-auto-merge",
    "disable-auto-merge",
  ] as const),
  // `fj` does not check out by number, so the command is one any clone can run.
  checkoutCommand: ({ number, repositoryUrl }) =>
    repositoryUrl
      ? `git fetch '${repositoryUrl.replaceAll("'", "'\\''")}' ${changeRequestHeadRef(number)} && git checkout -B pulls/${number} FETCH_HEAD`
      : null,
  // The archived tea also took `pull` for `pulls` and `m` for `merge`.
  changeRequestCloseCommand: /\b(?:tea\s+(?:pr|pulls?)|(?:fj|gt)\s+pr)\s+(?:merge|m|close)\b/u,
  authorProfileUrl: () => null,
  hardLineBreaks: true,
  githubEmoji: true,
  // Forgejo refuses a change request review without a summary, even with inline comments.
  reviewSummaryRequired: (verdict) => verdict === "request-changes",
  checkoutCommandArgument: (input) => CHECKOUT_COMMAND.exec(input)?.[1]?.trim() ?? null,
  isChangeRequestReference: (url) => CHANGE_REQUEST_REFERENCE.test(url),
  checkoutChangeRequestHost: () => null,
  changeRequestHeadRef,
  recognizeRemote: ({ remoteUrl, host, hostname }) =>
    isForgejoHost(hostname)
      ? {
          kind: KIND,
          name: "Forgejo",
          baseUrl: /^https?:/iu.test(remoteUrl) ? new URL(remoteUrl).origin : `https://${host}`,
        }
      : null,
  changeRequestHost,
  // The web URL resolved from the signed-in account carries the mount an SSH remote lacks.
  isChangeRequestInRepository: (identity, link) => {
    const web = httpUrl(identity.webUrl);
    const repository = web
      ? web.pathname
      : (identity.displayName ??
        (identity.owner && identity.name ? `${identity.owner}/${identity.name}` : null));
    return (
      repository !== null &&
      sameRepositoryPath(repository, link.repository) &&
      isOnProjectInstance(identity, link)
    );
  },
  // A server mounted below a path serves only repositories under that mount.
  canReadChangeRequestOnHost: isOnProjectInstance,
});
