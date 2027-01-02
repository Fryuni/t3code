# ADR 0044: Protect native client operations during upstream sync

Keep upstream's native integrations and drop each correction independently
when upstream provides the same behavior.

- A WSL clipboard read can fail while Enter waits on a paste. Cancel that send
  and offer a retry. A successful empty read leaves the send alone.
- Linux package installation can wait for authorization. Leave the installer
  in control of restarting the app. Settings are saved for the next launch.
- Chromium can clip thousands of accessibility rows to one edge. Reuse an
  earlier branch's coverage to avoid comparing identical rows in pairs.
  Thin dividers that only overlap their own ancestors must keep their bounds.
- Safari cookie offsets can repeat. Reject pages too small for the declared
  records before allocating a range for each offset.
- Nitro's system document viewer buffers the file. Enforce its size limit at
  both entry points, including the fallback after a text decoding failure,
  and check the response length and streamed bytes independently.
- Android can deliver Enter twice with different action IDs across versions.
  Submit a secure field once on the initial key press or on a software
  keyboard Done action.
- Nitro on Android uses the same atomic writer for documents and cache files.
  If the same-directory rename fails, reject the write and remove only the
  temporary file. Copying over the destination can erase unsent messages or
  drafts if the copy fails.
- A Linux tray host can disappear or decline a replacement icon. Allow a
  short registration delay and close normally unless the watcher lists the
  icon and a host is present.
- Only the menu click waiting for an update check should present its result.
  A resolved native download can still deliver invalid metadata. Wait for
  event handling before reporting success or clearing the retry record.
- A preview control broadcast can replay the last dialog before the server
  receives its answer. Suppress repeats only during continuous ownership.
  Keep open alerts through disconnects, but retry a pending dialog after
  reconnect or a handoff if the server missed the answer.
- Siri needs the actual connection phase when counting work on another
  machine. Keep the reconnect grace period for displayed rows only.
- An issue's update time can stay unchanged when labels change. Compare the
  two visible label names and colors as well as the total count.
- Nitro uses the shared server config decoder. Reusing a digest after losing
  settings during decoding can prevent the host from sending them again.
- UIKit can defer installing the search controller until navigation settles.
  Apply the latest query once it exists so restored filters match the field.

Upstream `e0c18a1e58` filters hidden threads out of Siri’s counts.
Keep upstream's visible thread filtering. During reconnect, supply live phases
when computing delegated work too. Correcting a parent row after aggregation
cannot exclude a disconnected child on another machine.
