# ADR 0046: Check branch PR ownership per thread

A fork can track `origin` while the project identifies `upstream`. In that case the server can confirm the branch's PR without saving it as the project's branch PR. Treating every explicitly linked PR as another thread's work then blocks the very thread that linked it.

Share the Git lookup, not the settlement decision. When a branch lookup finds a PR linked anywhere, only threads with a matching visible link from before merge or close can settle from it. Compare the full PR key, not the branch name. A synced merge takes precedence over a cached close: the PR may have reopened and merged, and treating it as closed would bypass the user's merge setting. Keep this distinction when merging upstream, or drop the patch once upstream handles both the linking thread and unlinked threads sharing its checkout.
