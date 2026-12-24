# ADR 0039: Android Nitro pages through supported media only

- Status: accepted
- Date: 2026-12-14
- Compared with upstream: `pingdotgg/t3code` at `fa1b6d7fcf` (2026-12-24)

The composer passes every draft attachment to the native preview, including
documents. Android's inline viewer can play recordings and videos and display
images. Paging from a recording to a PDF sent the PDF to the image decoder
and displayed a blank page.

Keep the supported attachments in draft order and use their original indices
for the initial selection, file and label. Tapping a document still opens the
external viewer. Keep this filtering in Android so iOS Quick Look continues
to receive the complete draft.

Drop the filter when upstream handles mixed attachments on every page, either
by skipping unsupported formats or by presenting a document viewer.
