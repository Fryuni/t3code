# ADR 0026: Show Cite for touch text selections

A mobile browser long-press can emit `contextmenu` and `pointercancel` without a mouse release. Neither event should dismiss **Cite** for touch. Selection handles also move without pointer events, so show the action at the selection edges once selection changes or scrolling settle. Explicit dismissal still lasts until the next press.

Upstream `67949218ea` implements long presses and handle adjustments on
Android Chrome and iOS Safari. Use its selection observer and browser tests.
The fork's separate touch path and synthetic mouse context menu test are retired.
