# ADR 0038: Desktop focus and startup across process boundaries

- Status: accepted
- Date: 2026-12-14
- Compared with upstream: `pingdotgg/t3code` at `0d349bda35` (2026-12-17)

The fork publishes a server only ([ADR 0011](0011-fork-release-source.md)), but
contributors also run desktop builds from source. Keep three corrections to the
desktop behavior imported in this sync.

- Direct text insertion into an unfocused preview can crash Electron if another
  process owns the focused frame. Follow open shadow roots during both focus
  probes. Refuse direct input when a closed root hides the destination.
- A Linux channel switch must start the target installation. Advertise the
  configured launcher before the AppImage or executable, since shared Electron
  needs a wrapper to select the app. Clear the old install's launcher paths
  when switching channels so the new app registers links to itself. Ordinary
  restarts retain their environment.
- A secondary WSL backend can refuse startup after Settings reads its state.
  Notify open Access settings when the error changes so the existing state
  read shows the refusal and clears it on recovery. Keep the notification
  optional for older desktop bridges.

On upstream sync, drop each correction independently once upstream provides
equivalent focus safety, launcher selection and isolation, or live WSL status.
