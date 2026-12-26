# ADR 0023: Split leading commands in a new thread’s first prompt

Some provider modes require a slash command before the first prompt. On servers advertising `threadLaunchSetupMessages`, web and desktop draft launches (including multiple models) and mobile New task delivery send leading command lines as separate `setupMessages` in one launch. Existing threads and older servers keep the original message.

Use upstream’s `SLASH_COMMAND_PATTERN` and trimming rules. A context link ends the command prefix; if all lines are commands the last is the prompt. Offer commands on each leading line. Derive setup ids from the prompt id so retries and mobile **Work locally** recover the launch without unrelated follow-ups. Keep attachments, context, title and output schema with the prompt.

Separate RPCs could race queue promotion. Start the first message with workspace preparation and enqueue the rest in order before scheduling preparation. Check claim replay on the first message only. A later dispatch failure must fail the preparing run, not strand it or replay past it. Failed preparation holds the whole queue, including wakes and fresh scheduled runs: no provider ran. Retry or explicit user recovery may release it. Provider rejection after setup follows normal queue rules.

On merge, keep upstream’s launch and replay machinery with these ordering, failure and capability checks until it supports equivalent first-prompt commands.
