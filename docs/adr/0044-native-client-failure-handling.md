# ADR 0044: Protect native client operations during upstream sync

- Status: accepted
- Date: 2026-12-21
- Compared with upstream: `pingdotgg/t3code` at `bba2261476` (2026-12-24)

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
