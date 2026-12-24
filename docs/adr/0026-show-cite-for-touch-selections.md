# ADR 0026: Show Cite for touch text selections

- Status: accepted
- Date: 2026-10-26
- Compared with upstream: `pingdotgg/t3code` at `bba2261476` (2026-12-24)

Selecting assistant text in a mobile browser (seen on Chrome for Android) never
showed the **Cite** button. A touch selection starts with a long-press. That
long-press fires `contextmenu` and `pointercancel`, and both dismissed the
selection action. The handles that adjust the selection afterwards fire no
pointer events, so the `mouseup` that shows the action on desktop never came.

[`observeSelectionActions`](../../apps/web/src/lib/selectionActions.ts) now
remembers whether the last primary pointer was touch. For touch it ignores
`contextmenu`, does not dismiss on `pointercancel`, and shows the action once
`selectionchange` or scrolling has settled for 150 ms. An explicit dismissal,
such as Escape, still holds until the next press. Mouse and pen behaviour is
unchanged.

Upstream's observer can now show double- and triple-click selections at once
([pingdotgg/t3code#33221](https://github.com/pingdotgg/t3code/pull/33221)), which is mouse only;
its tests and the fork's touch tests share `selectionActions.browser.test.ts`. Upstream's
observer also listens for Escape on the element and consumes it while the action shows
([pingdotgg/t3code#46482](https://github.com/pingdotgg/t3code/pull/46482)); that sits beside
the fork's touch `pointercancel` handler. Upstream now places the toolbar from the
selection's edges instead of the release point
([pingdotgg/t3code#50871](https://github.com/pingdotgg/t3code/pull/50871)), then brought back cursor placement for mouse selections
([#52849](https://github.com/pingdotgg/t3code/pull/52849)). Share upstream's touch flag
so a long press still uses the selection edges. Keep the long-press handlers because
upstream still waits for a mouse release.

When updating from upstream, keep the touch path if upstream's observer still
waits for `mouseup`. Remove this if upstream handles touch selections itself.
