# ADR 0018: Preserve dead-key input in the composer

- Status: accepted
- Date: 2026-10-14
- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

The composer's selection-surround shortcut treated every nonempty text-input
replacement range as selected text. Dead keys also replace provisional text when
the next key commits their result: quote followed by Space could therefore insert
three quotes and select the middle one instead of committing a single quote.

Only surround text when the editor has a nonempty selection, the replacement range
is that selection, and no composition is active or pending. Also check the default
input transaction's composition metadata:
a final DOM replacement can arrive after the composing flag clears while the state
still holds the pre-composition selection. ProseMirror already tracks that pending
edit, so the composer needs no separate composition state or timeout. Keep native
replacement behavior for composition, and preserve surrounding
deliberately selected text with quotes, brackets, and formatting markers. The
[shared handler](../../apps/web/src/composer-selection-surround.ts) applies to the
rich-text composer on web and desktop; mobile uses a separate native editor. No provider, transport, or connection-mode behavior changes.

A quote entered through a dead-key sequence replaces selected text, as in a native
input. The surrounding shortcut applies to direct character input.

Upstream later fixed the collapsed-caret case itself
([pingdotgg/t3code#20350](https://github.com/pingdotgg/t3code/pull/20350)) with the
composing and selection-range guards, inline in the rich-text editor. Its rule still
surrounds selected text when a dead key's final DOM replacement arrives after
`compositionend`, so it fails the fork's selected-text regressions. The fork took
upstream's range guard into the shared handler, kept the transaction metadata guard,
and runs both upstream's composer tests and its own; its DOM regressions run in the
browser test project, since upstream moved every DOM test into real Chromium.
Upstream then formats a selection typed over with `` ` ``, `*`, or `_` as code or italic
instead of wrapping it in the literal markers
([pingdotgg/t3code#14870](https://github.com/pingdotgg/t3code/pull/14870)); the shared
handler calls upstream's `surroundSelectionWithMark` after its guards, and the fork's
regressions expect a mark for those three. Upstream later skips its mention-boundary check
for a selection inside one code block
([pingdotgg/t3code#43609](https://github.com/pingdotgg/t3code/pull/43609)); the shared handler
took that guard too. Upstream then turned selection wrapping off in the plain-text composer
([pingdotgg/t3code#30170](https://github.com/pingdotgg/t3code/pull/30170)), so the editor
calls the shared handler only when rich text is on.

Use upstream's Select All handling ([#65328](https://github.com/pingdotgg/t3code/pull/65328)).
Accept either the document range or its text range, then wrap only the text.
The composition metadata check applies to both ranges.

When updating from upstream, preserve the selection, composing, and transaction
metadata guards. Keep regressions for both collapsed carets and selected text,
including DOM replacements flushed after composition ends.
Remove the fork implementation if upstream supplies equivalent behavior and passes
those regressions.
