import { describe, expect, it } from "vite-plus/test";

import {
  fillNewTaskWorkspaceBranch,
  filterNewTaskBranches,
  resolveNewTaskBranchLabel,
  resolveNewTaskBranchWorktreePath,
  resolveNewTaskWorkspaceSelection,
  resolveNewTaskWorktreeBranch,
} from "./new-task-context-presentation";

describe("resolveNewTaskWorkspaceSelection", () => {
  const fallback = { mode: "worktree", branch: null, worktreePath: null } as const;

  it("falls back to the current checkout when a non-git project defaults to worktree", () => {
    expect(
      resolveNewTaskWorkspaceSelection({ selection: undefined, fallback, isGitRepo: false }),
    ).toEqual({ mode: "local", branch: null, worktreePath: null });
  });
});

describe("resolveNewTaskBranchWorktreePath", () => {
  it("does not reuse an existing worktree while creating a new one", () => {
    expect(
      resolveNewTaskBranchWorktreePath({
        workspaceMode: "worktree",
        projectCwd: "/repo",
        branchWorktreePath: "/repo/.t3/worktrees/feature",
      }),
    ).toBeNull();
  });
});

describe("resolveNewTaskBranchLabel", () => {
  it("labels an existing branch without a base or remote suffix", () => {
    expect(
      resolveNewTaskBranchLabel({
        branchName: "feature/existing",
        startFromOrigin: true,
        createNewBranch: false,
        workspaceMode: "worktree",
      }),
    ).toBe("feature/existing");
  });
});

describe("resolveNewTaskWorktreeBranch", () => {
  const branches = [
    { name: "main", isRemote: false, current: true, worktreePath: "/repo" },
    { name: "feature/elsewhere", isRemote: false, current: false, worktreePath: "/worktrees/a" },
    { name: "feature/free", isRemote: false, current: false, worktreePath: null },
  ];

  it.each([
    { case: "the current checkout", selected: "main", expected: null },
    { case: "another worktree's branch", selected: "feature/elsewhere", expected: null },
    { case: "a branch that is not listed", selected: "feature/unknown", expected: null },
    { case: "a free local branch", selected: "feature/free", expected: "feature/free" },
  ])(
    "with $case selected, checking out an existing branch keeps $expected",
    ({ selected, expected }) => {
      expect(
        resolveNewTaskWorktreeBranch({
          createNewBranch: false,
          selectedBranchName: selected,
          branches,
        }),
      ).toBe(expected);
    },
  );

  it("keeps any base branch when creating a new branch", () => {
    expect(
      resolveNewTaskWorktreeBranch({
        createNewBranch: true,
        selectedBranchName: "main",
        branches,
      }),
    ).toBe("main");
  });
});

describe("fillNewTaskWorkspaceBranch", () => {
  const branches = [
    { name: "origin/main", current: false, isDefault: true, isRemote: true },
    { name: "feature", current: true, isDefault: false, worktreePath: "/repo-feature" },
  ];
  const base = {
    branches,
    projectCwd: "/repo",
    worktreeDefaultSettled: true,
  };

  it("bases a new worktree on the default branch, even when only the remote has it", () => {
    expect(
      fillNewTaskWorkspaceBranch({
        ...base,
        selection: { mode: "worktree", branch: null, worktreePath: null },
      }),
    ).toEqual({ mode: "worktree", branch: "origin/main", worktreePath: null });
  });

  it("follows the current checkout only for a local selection the user just chose", () => {
    const selection = { mode: "local", branch: null, worktreePath: null } as const;
    expect(fillNewTaskWorkspaceBranch({ ...base, selection })).toBe(selection);
    expect(
      fillNewTaskWorkspaceBranch({
        ...base,
        selection: { ...selection, followsCurrentCheckout: true },
      }),
    ).toEqual({
      mode: "local",
      branch: "feature",
      worktreePath: "/repo-feature",
      followsCurrentCheckout: true,
    });
  });

  it("keeps an explicit branch", () => {
    const selection = { mode: "worktree", branch: "release", worktreePath: null } as const;
    expect(fillNewTaskWorkspaceBranch({ ...base, selection })).toBe(selection);
  });

  it("prefers the project's default base branch, even before refs list it", () => {
    const selection = { mode: "worktree", branch: null, worktreePath: null } as const;
    expect(
      fillNewTaskWorkspaceBranch({ ...base, selection, defaultBaseBranch: "release/next" }),
    ).toEqual({ ...selection, branch: "release/next" });
  });

  it("picks no base for a worktree that checks out an existing branch", () => {
    const selection = { mode: "worktree", branch: null, worktreePath: null } as const;
    expect(
      fillNewTaskWorkspaceBranch({
        ...base,
        selection,
        defaultBaseBranch: "dev",
        createsBranch: false,
      }),
    ).toBe(selection);
  });
});

describe("filterNewTaskBranches", () => {
  it("finds a Greek branch when the uppercase query prefix ends in sigma", () => {
    for (const query of ["feature/ΟΣ", "feature/οσ"]) {
      expect(filterNewTaskBranches([{ name: "feature/ΟΣΑ" }], query)).toEqual([
        { name: "feature/ΟΣΑ" },
      ]);
    }
  });
});
