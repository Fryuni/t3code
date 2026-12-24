# ADR 0042: Android Nitro swipe actions survive row recycling

- Status: accepted
- Date: 2026-12-19
- Compared with upstream: `pingdotgg/t3code` at `fa1b6d7fcf` (2026-12-24)

Android can recycle a thread row between finger release and the end of its
dismiss animation. Dispatch the committed action once on release so cancelling
the animation cannot discard it. Clear offsets on detach. If an action fails
while the list scrolls, restore each sibling's translation to zero independently
of its changing position.

Thread rows supply actions lazily. TalkBack must be able to request the same
actions and menus without a prior drag, and a reused row must forget the
previous thread's actions. Snooze can become available on a timer without a
row change. Resolve actions for each new gesture and accessibility query.
Keep the two results separate so a query cannot change an active drag.
Archive also refreshes static actions when its relative timestamps change.
Keep the action under the finger through same-row refreshes while updating
TalkBack immediately. Removing all actions or recycling the row cancels the drag.

**Implemented upstream for gesture refresh.** Upstream refreshes lazy actions
on each new swipe ([#62217](https://github.com/pingdotgg/t3code/pull/62217)).
Use the same reset on touch down. The fork still needs independent snapshots
because a TalkBack query can arrive during a swipe.

Keep upstream's gestures and menu picker. Drop each adjustment once upstream
handles the corresponding cancellation, restoration or accessibility case.
