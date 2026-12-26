# ADR 0022: Add checkouts from project settings

Offer another checkout from project settings so users need not start a draft or
re-enter the remote. Consider all connected machines missing from the project group,
not just the selected settings scope, even if the existing checkout is offline.
Exclude scratch and **Keep separate** projects: a copy would not join the group.

Use upstream's add-to-machine dialog and grant checks on web and desktop. Mobile
uses the existing clone or folder screens and preserves a shared project title.
Prefill only a portable repository-root remote, using a fork's origin rather than
its upstream so grouping survives. Strip credentials with upstream's clone helper;
fall back to folder selection for ambiguous identities or machine-local remotes.

On merge, retain only the missing settings entry points and eligibility rules.
Do not fork the clone flow, remote credential handling or section visibility.
