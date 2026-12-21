# ADR 0045: Describe the scope of approved feedback reports

- Status: accepted
- Date: 2026-12-21
- Compared with upstream: `pingdotgg/t3code` at `b5005f643a` (2026-12-21)

The server can include speaker and tool activity from earlier turns even
when a user leaves conversation text off. Keep the privacy policy clear
about that distinction so users know what approving a report shares.
Use upstream's wording once it covers recent turns and the separate choice
to include message text. Recheck both if the server changes its trace window.
