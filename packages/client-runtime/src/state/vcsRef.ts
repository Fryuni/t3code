import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { VcsListRefsResult, VcsRef as ContractVcsRef } from "@t3tools/contracts/git";

export interface VcsRefTarget {
  readonly environmentId: EnvironmentId | null;
  readonly cwd: string | null;
  readonly query?: string | null;
}

export type VcsRef = ContractVcsRef;

/**
 * Whether a branch can be checked out in a separate worktree. A remote ref checks out the
 * local branch the server creates for it.
 */
export function canCheckoutBranchInNewWorktree(
  ref: Pick<VcsRef, "current" | "worktreePath"> | null | undefined,
): boolean {
  return ref != null && !ref.current && !ref.worktreePath;
}

export function mergeBranchRefPages(pages: ReadonlyArray<VcsListRefsResult>) {
  const refs = new Map<string, VcsRef>();
  for (const page of pages) {
    for (const ref of page.refs) {
      const previous = refs.get(ref.name);
      // Older servers can return both refs for a short name that checks out the local branch.
      if (!ref.isRemote || previous === undefined || previous.isRemote) {
        refs.set(ref.name, ref);
      }
    }
  }
  return [...refs.values()];
}
