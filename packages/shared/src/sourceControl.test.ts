import { describe, expect, it } from "vite-plus/test";

import {
  foldRepositoryKey,
  isSshRemoteUrl,
  normalizeSourceControlRepository,
  userlessScpRemoteHost,
} from "./sourceControl.ts";

describe("isSshRemoteUrl", () => {
  it.each([
    "git@github.com:owner/repo.git",
    "ssh://git@github.com/owner/repo.git",
    "github.com:owner/repo.git",
  ])("reads %s as SSH", (remoteUrl) => {
    expect(isSshRemoteUrl(remoteUrl)).toBe(true);
  });

  it.each([
    "https://github.com/owner/repo.git",
    "C:/repos/repo",
    "-oProxyCommand=x@github.com:owner/repo.git",
  ])("does not read %s as SSH", (remoteUrl) => {
    expect(isSshRemoteUrl(remoteUrl)).toBe(false);
    expect(userlessScpRemoteHost(remoteUrl)).toBeNull();
  });
});

it("folds repository paths without losing Forgejo instance path case", () => {
  expect(normalizeSourceControlRepository("Forge/Owner/Repo", "forgejo")).toBe("Forge/owner/repo");
  expect(normalizeSourceControlRepository("Forge/Owner/Repo")).toBe("Forge/owner/repo");
  expect(normalizeSourceControlRepository("Group/Subgroup/Repo", "gitlab")).toBe(
    "group/subgroup/repo",
  );
  // Owner and name share one spelling however they are percent-encoded.
  expect(normalizeSourceControlRepository("Forge/Owner/Sample%20%28Beta%29")).toBe(
    normalizeSourceControlRepository("Forge/owner/Sample (Beta)"),
  );
});

it("folds a repository key's host and owner/name, keeping a Forgejo mount", () => {
  expect(foldRepositoryKey("GIT.EXAMPLE.TEST/Forge/Owner/Repo", "forgejo")).toBe(
    "git.example.test/Forge/owner/repo",
  );
  expect(foldRepositoryKey("GitLab.com/Group/Sub/Repo", "gitlab")).toBe(
    "gitlab.com/group/sub/repo",
  );
});
