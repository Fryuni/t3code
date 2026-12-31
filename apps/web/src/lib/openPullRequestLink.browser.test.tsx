import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";

const state = vi.hoisted(() => ({
  preview: vi.fn(),
  projects: undefined as ReadonlyArray<unknown> | undefined,
  threadShells: undefined as
    | Readonly<Record<string, { projectId: string; worktreePath: string | null }>>
    | undefined,
}));
vi.mock("../state/use-atom-query-runner", () => ({ useAtomQueryRunner: () => state.preview }));
vi.mock(import("../state/environments"), async (original) => ({
  ...(await original()),
  usePrimaryEnvironmentId: () => EnvironmentId.make("local"),
}));
vi.mock("../state/entities", async (original) => ({
  ...(await original<typeof import("../state/entities")>()),
  readProjects: () => state.projects ?? [project],
  useProjects: () => [project],
  readProject: () => project,
  readThreadShell: (ref: ScopedThreadRef) =>
    state.threadShells?.[scopedThreadKey(ref)] ?? { projectId: "project", worktreePath: null },
}));
vi.mock("../state/server", async (original) => {
  const { Atom } = await import("effect/reactivity");
  return {
    ...(await original<typeof import("../state/server")>()),
    environmentServerConfigsAtom: Atom.make(
      new Map([
        ["local", {}],
        ["remote", {}],
      ]),
    ),
  };
});

import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { __setClientSettingsForTests } from "../hooks/useSettings";
import { AppAtomRegistryProvider } from "../rpc/atomRegistry";
import { useRightPanelStore } from "../rightPanelStore";
import { useDiffPanelStore } from "../diffPanelStore";
import { useOpenChangeRequestLink, useOpenPrLink } from "./openPullRequestLink";

const environmentId = EnvironmentId.make("local");
const threadRef = scopeThreadRef(environmentId, ThreadId.make("thread"));
const project = {
  id: "project",
  environmentId,
  workspaceRoot: "/repo",
  repositoryIdentity: {
    provider: "github",
    canonicalKey: "github.com/effect-ts/effect",
    displayName: "Effect-TS/effect",
    locator: {
      source: "git-remote",
      remoteName: "origin",
      remoteUrl: "https://github.com/Effect-TS/effect.git",
    },
  },
};
const commitUrl = `https://github.com/Effect-TS/effect/commit/${"a".repeat(40)}?plain=1#diff-original`;
const pullRequestUrl = "https://github.com/Effect-TS/effect/pull/86";

function CommitLink({
  url = commitUrl,
  targetRef = threadRef,
}: {
  url?: string;
  targetRef?: ScopedThreadRef;
}) {
  const open = useOpenChangeRequestLink(targetRef);
  return (
    <a href={url} onClick={(event) => open(event, url)}>
      Commit
    </a>
  );
}

function ThreadPullRequestLink() {
  const open = useOpenChangeRequestLink(threadRef);
  return (
    <a href={pullRequestUrl} onClick={(event) => open(event, pullRequestUrl)}>
      Pull request
    </a>
  );
}

function setup() {
  state.projects = undefined;
  state.threadShells = undefined;
  state.preview.mockReset().mockResolvedValue(AsyncResult.success({ sources: [] }));
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    pullRequestLinksOpenInApp: true,
    browserLinkTarget: "system",
  });
  useDiffPanelStore.setState({
    byThreadKey: {},
    branchBaseRefByThreadKey: {},
  });
  useRightPanelStore.setState({ byThreadKey: {}, userActionRevisionByThreadKey: {} });
}

it("opens an available commit in the closed Diff pane without the pane resetting it", async () => {
  setup();
  const sha = "a".repeat(40);
  state.preview.mockResolvedValue(
    AsyncResult.success({ sources: [{ kind: "commit", headRef: sha }] }),
  );
  await using screen = await render(
    <AppAtomRegistryProvider>
      <CommitLink />
    </AppAtomRegistryProvider>,
  );
  await screen.getByRole("link", { name: "Commit" }).click();
  await vi.waitFor(() =>
    expect(useDiffPanelStore.getState().byThreadKey).toEqual({
      [scopedThreadKey(threadRef)]: { kind: "commit", sha, baseRef: null },
    }),
  );
});

const remote = EnvironmentId.make("remote");
const remoteThread = scopeThreadRef(remote, threadRef.threadId);

function RemotePrLink({ url, sidebar }: { url: string; sidebar: boolean }) {
  const open = useOpenPrLink(sidebar ? undefined : remoteThread);
  return (
    <button onClick={(event) => open(event, url, sidebar ? remoteThread : undefined)}>
      Open PR
    </button>
  );
}

async function openRemotePr(url: string, sidebar: boolean) {
  await using screen = await render(
    <AppAtomRegistryProvider>
      <RemotePrLink url={url} sidebar={sidebar} />
    </AppAtomRegistryProvider>,
  );
  await screen.getByRole("button", { name: "Open PR" }).click();
  return useRightPanelStore.getState().byThreadKey[scopedThreadKey(remoteThread)]?.surfaces[0];
}

it.each([
  ["github", "https://github.com", "acme/repo", "pull/42"],
  ["github", "https://github.acme.test", "acme/repo", "pull/42"],
  ["gitlab", "https://gitlab.com", "acme/group/repo", "-/merge_requests/42"],
  ["forgejo", "http://forge.test:3000", "Forge/acme/repo", "pulls/42"],
  ["bitbucket", "https://bitbucket.org", "acme/repo", "pull-requests/42"],
  ["azure-devops", "https://dev.azure.com", "acme/project/_git/repo", "pullrequest/42"],
] as const)(
  "opens %s PRs beside the thread's own checkout on %s",
  async (provider, origin, repository, path) => {
    setup();
    const webUrl = `${origin}/${repository}`;
    const own = {
      ...project,
      environmentId: remote,
      repositoryIdentity: {
        provider,
        canonicalKey: `${new URL(origin).host}/${repository}`,
        displayName: repository,
        webUrl,
        locator: { ...project.repositoryIdentity.locator, remoteUrl: `${webUrl}.git` },
      },
    };
    state.projects = [{ ...own, environmentId }, { ...own, id: "other" }, own];
    const url = `${webUrl}/${path}`;
    const panel = await openRemotePr(url, false);
    expect(panel).toMatchObject({
      kind: "pull-request",
      projectId: own.id,
      repository,
      number: 42,
      url,
    });
    expect(panel).not.toHaveProperty("environmentId");
  },
);

it.each(["own", "other", "external"])(
  "keeps sidebar PR links in the thread environment: %s",
  async (match) => {
    setup();
    const own = { ...project, environmentId: remote };
    state.projects = [
      project,
      ...(match === "external" ? [] : [{ ...own, id: "other" }]),
      {
        ...own,
        repositoryIdentity:
          match === "own"
            ? project.repositoryIdentity
            : {
                ...project.repositoryIdentity,
                canonicalKey: "elsewhere.test/acme/other",
                displayName: "acme/other",
                locator: {
                  ...project.repositoryIdentity.locator,
                  remoteUrl: "https://elsewhere.test/acme/other.git",
                },
              },
      },
    ];
    const tab = { opener: window, document: document.implementation.createHTMLDocument() };
    using open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const panel = await openRemotePr(pullRequestUrl, true);
    if (match === "external") {
      expect(panel).toBeUndefined();
      expect(tab.document.querySelector("a")?.href).toBe(pullRequestUrl);
    } else {
      expect(open).not.toHaveBeenCalled();
      expect(panel).toMatchObject({ projectId: match === "own" ? project.id : "other" });
      expect(panel).not.toHaveProperty("environmentId");
    }
  },
);
it("keeps the last scope pick when a pending commit lookup finishes", async () => {
  setup();
  const result = AsyncResult.success({ sources: [{ kind: "commit", headRef: "a".repeat(40) }] });
  const lookup = Promise.withResolvers<typeof result>();
  state.preview.mockReturnValueOnce(lookup.promise);
  const store = useDiffPanelStore.getState();
  store.selectGitScope(threadRef, "unstaged");
  await using screen = await render(
    <AppAtomRegistryProvider>
      <CommitLink />
    </AppAtomRegistryProvider>,
  );
  await screen.getByRole("link", { name: "Commit" }).click();
  expect(state.preview).toHaveBeenCalledOnce();
  store.selectGitScope(threadRef, "branch");
  store.selectGitScope(threadRef, "unstaged");
  lookup.resolve(result);
  await lookup.promise;
  expect(useDiffPanelStore.getState().byThreadKey[scopedThreadKey(threadRef)]).toEqual({
    kind: "unstaged",
  });
});

it("opens a thread's pull request beside it when its project is a folder with no remote", async () => {
  setup();
  using open = vi.spyOn(window, "open").mockReturnValue(null);
  state.projects = [{ ...project, repositoryIdentity: null }];
  await using screen = await render(
    <AppAtomRegistryProvider>
      <ThreadPullRequestLink />
    </AppAtomRegistryProvider>,
  );
  await screen.getByRole("link", { name: "Pull request" }).click();
  expect(useRightPanelStore.getState().byThreadKey[scopedThreadKey(threadRef)]).toMatchObject({
    isOpen: true,
    surfaces: [{ kind: "pull-request", projectId: "project", number: 86 }],
  });
  expect(open).not.toHaveBeenCalled();
});
