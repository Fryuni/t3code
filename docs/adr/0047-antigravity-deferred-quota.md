# Check Antigravity background replies for quota exhaustion

- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

Antigravity can report a quota error after `session/prompt` returns, including on a background wake with no new prompt. To catch short reset windows before the open-reply timeout expires, match its native message ID to an error step in that session and use the existing usage-limit recovery path; anchor relative resets to receipt of the first chunk, even when replaying a buffered wake. Fail unfinished foreground tools before reporting the failed turn, just as on a prompt failure. Preserve this check across upstream changes until native settlement reports these failures directly, without treating quoted warnings or unrelated past errors as failures.

Upstream detects blank final replies ([#64896](https://github.com/pingdotgg/t3code/pull/64896)).
Keep that check alongside the background quota check. An empty reply alone
does not identify a quota error.
