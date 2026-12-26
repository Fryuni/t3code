# ADR 0017: Split terminals with mod+s

Leave Ctrl+D available for EOF. Use `mod+s` and `mod+shift+s` for terminal
splits on all platforms, scoped to terminal focus so they don't conflict with
stash or settle.

Use upstream’s one-time default migration to replace untouched `mod+d` rules
in place. A move to a different key must respect existing bindings and explicit
unassignments. Leave custom rules alone. If upstream moves off `mod+d`, adopt
its defaults and migrate untouched fork bindings too.
