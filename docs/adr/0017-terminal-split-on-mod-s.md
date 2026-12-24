# ADR 0017: Split terminals with mod+s

- Status: accepted
- Date: 2026-10-11
- Compared with upstream: `pingdotgg/t3code` at `bba2261476` (2026-12-24)

Upstream binds `terminal.split` to `mod+d` and `terminal.splitVertical` to
`mod+shift+d` while a terminal is focused. Outside macOS `mod` is Ctrl, and
Ctrl+D is how a terminal user sends EOF to close a shell or end input. Taking it
for a split surprises exactly the people the terminal serves.

The fork binds the splits to `mod+s` and `mod+shift+s` under `terminalFocus` in
[`DEFAULT_KEYBINDINGS`](../../packages/shared/src/keybindings.ts). Those shortcuts
already belong to `composer.stash` and `thread.settle`, but only under
`!terminalFocus`, so the contexts do not overlap. macOS users move from Cmd+D to
Cmd+S too, so one rule covers every platform.

Startup sync only backfills commands missing from a user's `keybindings.json`,
so existing configs would keep `mod+d`. The late-default list in
[`keybindings.ts`](../../apps/server/src/keybindings.ts) uses `match` and `replaceWith`
for the two split rules: on one startup, an untouched old default is swapped in
place for the new rule when its shortcut is free, and the migration id is
recorded so a user who chooses `mod+d` again keeps it. Customized split
shortcuts are left alone. The untouched-default check uses upstream's rule comparison,
which matches equivalent spellings of a shortcut or `when` expression since
[pingdotgg/t3code#25556](https://github.com/pingdotgg/t3code/pull/25556).
Upstream now lets a user unassign a default, stored as the rule with `when: "false"`
([pingdotgg/t3code#28687](https://github.com/pingdotgg/t3code/pull/28687)), and its late
defaults skip a rule the user unassigned. The fork applies that check to shortcuts that move to a new key
too, so an unassigned `mod+s` split is not added back.
Upstream now reads each late default's rules from `DEFAULT_KEYBINDINGS` through
`defaultKeybinding` ([pingdotgg/t3code#49707](https://github.com/pingdotgg/t3code/pull/49707)).
The fork's entries read their new rule the same way. The `mod+d` rules they replace are no
longer defaults, so those stay written out.

**Implemented upstream for in-place replacement.** The Ctrl+Tab migration
([#59119](https://github.com/pingdotgg/t3code/pull/59119)) can replace a rule
without adding another, even in a full config. The fork dropped its `replaceOnly`
loop. Keep the availability check when moving to a different shortcut so a split
cannot take over a user's binding. Upstream's same-key replacements still run unchanged.

Upstream preserves extra fields on saved rules during default sync
([#57905](https://github.com/pingdotgg/t3code/pull/57905)). Keep the original JSON for
every entry the migration leaves alone, including when a split shortcut changes in place.

When updating from upstream, keep the `mod+s` defaults, the two
`terminal.split*` migration entries, and the in-place replacement in startup sync.
If upstream moves the splits off `mod+d` itself, adopt its shortcut and replace
these entries with ones that also move fork users off `mod+s`.
