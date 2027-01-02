# ADR 0038: Desktop focus and startup across process boundaries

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
  let a failed WSL check redirect a CLI change to Windows. Use upstream's
  availability checks.
- Upstream separated hold and double-press quit gestures. Only double-press
  mode should ask for another press. Settings and the overlay must agree
  with the active shortcut.
- Quit must interrupt the wait for another process to release the home lock.
  A user who quits during startup should never see the ownership prompt or
  start a backend afterward.
- Tailscale accounts can change between setup and restart. Check the displayed
  MagicDNS name against fresh status and save the active tailnet before enabling
  Serve. If detection was deferred, require a live identity at confirmation.
  Reject Serve changes after a settings read failure. Disable Serve on disk
  and in the backend launch configuration before replacing a binding. If
  rollback fails, a backend restart must not publish the previous port on
  the new account. Capture the tailnet with the launch port and reject
  a replacement binding even if the native backend or WSL loopback became
  ready after the switch. Recheck the Windows host settings before WSL
  publishes or repairs a route. When desktop starts without a binding,
  create it only if still absent. A concurrent confirmation must win even
  across processes. An explicit disable must still stop the running launch.
  Retire a route using the previous launch's binding. Skip removal when the
  binding cannot be read.
- Windows resolves executables by extension within each PATH entry. Check the
  proposed PATH before adding the launcher folder and report a replacement
  command even at the expected path if it lacks the launcher marker.
  Check the same marker before offering a direct triage command on any
  platform, including the Windows host of a WSL backend.

On upstream sync, drop each correction independently once upstream provides
equivalent behavior, including the matching quit hints.
