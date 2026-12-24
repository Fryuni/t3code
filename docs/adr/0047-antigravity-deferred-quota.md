# Check Antigravity background replies for quota exhaustion

Antigravity can report a quota error after `session/prompt` returns, including on a background wake with no new prompt. To catch short reset windows before the open-reply timeout expires, match its native message ID to an error step in that session and use the existing usage-limit recovery path; anchor relative resets to the reply, not the end of the quiet period. Preserve this check across upstream changes until native settlement reports these failures directly, without treating quoted warnings or unrelated past errors as failures.
