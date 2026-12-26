# ADR 0018: Preserve dead-key input in the composer

ProseMirror can flush a dead key’s final replacement after `compositionend`, while the old selection still appears active. In the web and desktop rich-text composer, leave that edit to native replacement when the default transaction carries a composition id. Otherwise typing a quote can wrap text the user intended to replace.

Keep upstream’s selection, Select All and formatting logic. Drop the extra guard once upstream passes the composer input regressions for a collapsed caret, selected text during and after composition, and direct delimiter input.
