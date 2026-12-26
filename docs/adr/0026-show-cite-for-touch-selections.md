# ADR 0026: Show Cite for touch text selections

A mobile browser long-press can emit `contextmenu` and `pointercancel` without a mouse release. Neither event should dismiss **Cite** for touch. Selection handles also move without pointer events, so show the action at the selection edges once selection changes or scrolling settle. Explicit dismissal still lasts until the next press.

On merge, share upstream’s touch flag and preserve mouse and pen handling. Drop the touch path when upstream handles long-press and handle adjustments without `mouseup`.
