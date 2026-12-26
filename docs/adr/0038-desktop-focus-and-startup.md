# ADR 0038: Desktop focus and startup across process boundaries

- Status: accepted
- Date: 2026-12-14
- Compared with upstream: `pingdotgg/t3code` at `41d71e9a92` (2026-12-26)

The fork publishes a server only ([ADR 0011](0011-fork-release-source.md)), but
contributors also run desktop builds from source. Keep these corrections to
the desktop behavior imported from upstream.

- Direct text insertion into an unfocused preview can crash Electron if another
  process owns the focused frame. Follow open shadow roots during both focus
  probes. Refuse direct input when a closed root hides the destination.
- A Linux channel switch must start the target installation. Advertise the
  configured launcher before the AppImage or executable, since shared Electron
  needs a wrapper to select the app. Clear the old install's launcher paths
  when switching channels so the new app registers links to itself. Ordinary
  restarts retain their environment. The same rule applies to upstream's relaunch
  when a second instance arrives after the windows closed
  ([#59424](https://github.com/pingdotgg/t3code/pull/59424)).
- A secondary WSL backend can refuse startup after Settings reads its state.
  Notify open Access settings when the error changes so the existing state
  read shows the refusal and clears it on recovery. Keep the notification
  optional for older desktop bridges.
- The default WSL distro can change during a session. Manage the CLI in the
  running primary's distro and use the same runtime directory the backend
  selected from its login shell. A mounted server has no staged CLI. Disable
  installation but keep Remove available for any launcher bearing the app's
  marker, including one installed for a previous home. Never
  let a failed WSL check redirect a CLI change to Windows. **Implemented upstream for availability checks.**
  Upstream retains the native registry reader across rechecks
  ([#65777](https://github.com/pingdotgg/t3code/pull/65777)). Keep its implementation
  and test. The CLI still needs the running backend's distro and runtime path.
- Upstream separated hold and double-press quit gestures. Only double-press
  mode should ask for another press. Settings and the overlay must agree
  with the active shortcut.

On upstream sync, drop each correction independently once upstream provides
equivalent behavior, including the matching quit hints.
