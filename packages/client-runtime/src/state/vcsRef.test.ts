import type { VcsListRefsResult } from "@t3tools/contracts/git";
import * as Cause from "effect/Cause";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { describe, expect, it } from "vite-plus/test";

import { canCheckoutBranchInNewWorktree, summarizeBranchRefPages } from "./vcsRef.ts";

describe("canCheckoutBranchInNewWorktree", () => {
  it.each([
    {
      name: "an unused local branch",
      ref: { isRemote: false, current: false, worktreePath: null },
    },
    { name: "a remote ref", ref: { isRemote: true, current: false, worktreePath: null } },
  ])("allows $name", ({ ref }) => {
    expect(canCheckoutBranchInNewWorktree(ref)).toBe(true);
  });

  it.each([
    { name: "current checkout", ref: { isRemote: false, current: true, worktreePath: null } },
    {
      name: "another worktree",
      ref: { isRemote: false, current: false, worktreePath: "/worktrees/feature" },
    },
    { name: "unknown selection", ref: undefined },
    { name: "empty selection", ref: null },
  ])("requires another branch for $name", ({ ref }) => {
    expect(canCheckoutBranchInNewWorktree(ref)).toBe(false);
  });
});

it("keeps loaded refs and stops paging when the next page fails", () => {
  const firstPage: VcsListRefsResult = {
    refs: [{ name: "main", current: true, isDefault: true, worktreePath: null }],
    isRepo: true,
    hasPrimaryRemote: true,
    nextCursor: 100,
    totalCount: 101,
  };
  const failed = AsyncResult.failure<VcsListRefsResult, Error>(
    Cause.fail(new Error("Page two failed.")),
  );

  expect(summarizeBranchRefPages([AsyncResult.success(firstPage), failed])).toMatchObject({
    data: { refs: firstPage.refs, nextCursor: null },
    failed,
    loadingInitial: false,
    loadingMore: false,
  });
});
