# ADR 0021: Migrate legacy desktop catalog encryption keys

Renaming T3 Code from Alpha to Beta changed Electron’s Linux libsecret key.
Upstream backs up unreadable catalogs but cannot recover the saved connections.
Do not change the current encryption identity: that would strand newer catalogs.

If current-key decryption fails or yields an invalid document, try existing,
unlocked Alpha keys before falling back to upstream’s backup behavior. Validate
the document, not just padding. Rewrite the original plaintext under the current
key using the same atomic writer as registry migration, preserving unknown fields.
Serialize reads and writes so migration cannot overwrite a concurrent save.
Keep lookup bounded, Linux-only and read-only; a keyring or migration error must
not replace the original. Drop this when upstream recovers these catalogs.

Use upstream's recovery for truncated files and backup before replacement
(`0389597052`). Keep legacy key recovery and the check before saving under
the same lock. A migration failure must still stop the write.
