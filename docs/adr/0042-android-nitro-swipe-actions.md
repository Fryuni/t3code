# ADR 0042: Android Nitro swipe actions survive row recycling

Android can recycle a row before its dismiss animation ends. Dispatch a committed
action once on release, clear offsets on detach, and restore each sibling’s
translation independently if the action fails while the list scrolls.

Use upstream’s gesture refresh and TalkBack delegate on the tappable child.
Resolve actions for each query, including timer-driven changes, without replacing
the snapshot under the finger. Same-row refreshes must not disrupt a drag;
recycling or removing all actions must cancel it. Drop each adjustment once
upstream handles the corresponding case.
