# ADR 0030: Translate the fork’s interface copy

Fork-only interface text follows [upstream’s translation workflow](../internals/14_i18n.md) in every supported locale. Use the active locale’s resolver in helpers, preserve placeholders and reuse each catalog’s terminology.

On merge, keep upstream’s message wrappers and regenerate the affected catalogs rather than restoring obsolete keys. Translate remaining English seeds, including in new locales, and run `vp run i18n:check`. No separate translation system is needed.
