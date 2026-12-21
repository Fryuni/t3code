# ADR 0025: Select OhMyPi model presets per thread

- Status: accepted
- Date: 2026-10-26
- Compared with upstream: `pingdotgg/t3code` at `b5005f643a` (2026-12-21)

OhMyPi (`omp`) is a Pi fork that T3 runs through the Pi provider. Its model
presets assign models to every role (`default`, `task`, `plan`, `smol`, ...)
and a default thinking level. Neither Pi RPC nor omp's ACP mode exposes them,
so T3 could only change the main model.

When the Pi binary reports an `omp/<version>` version, discovery reads
`omp config get modelPresets --json` and lists each preset as a model with the
slug `preset:<name>` and a "Preset" qualifier. Its Thinking select is the one
for the preset's main model and starts at the preset's level. Config reads pass
the instance's `--profile` and time out on their own, so a slow read only loses
the presets, not the discovered models.

Applying a preset with omp's own `/modelpreset switch` writes roles to the
user's global config, and every running omp process reloads it, so one thread
would change all the others and the user's terminal. T3 instead starts every
Pi session with its own overlay file in T3's cache, listed last in
`PI_CONFIG_FILES` (omp reads it like `--config`; plain Pi ignores it), empty
until a turn selects a preset. Selecting one rewrites the overlay with the preset's
roles, `null` tombstones for roles the preset leaves out (as `/modelpreset
switch` clears them), and its thinking level, read fresh from omp; then the
turn sets the main model and thinking over RPC. Selecting a plain model empties
the overlay again. omp watches overlay files and reloads them about 200ms after
a write, so role models switch from the next role lookup. A restart would avoid
that delay, but ordinary message dispatch never consults the adapter's
selection-transition plan, so switching has to work inside the live session.

Presets without a `default` role are not listed, because T3 sets the main model
from it, and one written as an alias rather than `provider/model` fails with a
clear error. omp's `--smol`, `--slow`, and `--plan` flags and their
`PI_*_MODEL` variables are runtime overrides that outrank any overlay. `omp
config get` cannot read `--config` overlays from the instance's launch
arguments and returns same-name presets merged across config layers, where omp
takes the highest layer's entry whole; both are accepted gaps. Text
generation has no per-model filter, so a preset chosen there uses only its
main model. Upstream's text generation now matches a slug against the models Pi reports,
so a provider name containing `/` resolves
([pingdotgg/t3code#32585](https://github.com/pingdotgg/t3code/pull/32585)); a preset's main
model goes through the same match, and one `get_available_models` read serves both.
Upstream's text generation now applies the selection's thinking level after checking Pi's
version ([pingdotgg/t3code#26069](https://github.com/pingdotgg/t3code/pull/26069)), which a
preset's Thinking select goes through too. Upstream's discovery also lists models with
`--no-extensions` and marks those text generation cannot load
([pingdotgg/t3code#24110](https://github.com/pingdotgg/t3code/pull/24110)). Preset rows are
built from the main listing and never marked, so a preset whose main model only an extension
registers fails when text generation uses it; that is an accepted gap.

Upstream's message for an unusable default model
([pingdotgg/t3code#27513](https://github.com/pingdotgg/t3code/pull/27513)) gates
`pi auth check` on Pi's version, which omp's numbering always passes; when omp
cannot answer, the generic message shows.

Upstream runs every short-lived Pi process, such as discovery, text generation, and
thread forks, with `--offline`, so a stop mid-refresh cannot lose a rotated OAuth token
([pingdotgg/t3code#30187](https://github.com/pingdotgg/t3code/pull/30187)). omp rejects
that flag and exits at startup, which would drop its models, presets, and text generation.
The [launch builder](../../packages/provider-pi/src/server/mcpInjection.ts) sets
`PI_OFFLINE=1` instead, which Pi documents as the same switch and omp ignores, so omp keeps
its startup refresh.

Upstream's Pi service tiers ([pingdotgg/t3code#33177](https://github.com/pingdotgg/t3code/pull/33177))
read a model's `serviceTiers` into a Service Tier select and set the tier through T3's
extension command before each turn. A preset offers its main model's tiers, and preset
turns apply the tier through the same step as plain models. The preset's `auto` thinking
option belongs only in the Thinking select. Since upstream's thinking fix
([pingdotgg/t3code#32389](https://github.com/pingdotgg/t3code/pull/32389)), a preset switch
treats `set_model` as resetting thinking, as a plain model switch does. Upstream gave a plain
switch's `set_model` the longer session timeout, because extension `model_select` hooks can take
20 seconds ([pingdotgg/t3code#53371](https://github.com/pingdotgg/t3code/pull/53371)). That change
merged without a conflict and missed the preset's own `set_model`, so a slow hook still failed
preset turns; the preset call now uses the same timeout, and a test covers it.

Upstream now starts Pi through a restartable connection, so a session can respawn Pi on another
session file ([pingdotgg/t3code#37472](https://github.com/pingdotgg/t3code/pull/37472),
[#21512](https://github.com/pingdotgg/t3code/pull/21512)). The overlay belongs to the session,
not the connection: it is written once and passed to every spawn, so a respawned omp keeps the
selected preset's roles. Upstream also re-reads Pi's model before skipping a cached plain
selection, so a model an extension switched is restored
([pingdotgg/t3code#37512](https://github.com/pingdotgg/t3code/pull/37512)). A cached preset is
not re-read: an extension that switches the model under a preset keeps it until the thread
picks another selection. That is an accepted gap.

Upstream gives Pi default the active model's options
([#52847](https://github.com/pingdotgg/t3code/pull/52847)). Keep those capabilities
on the default row alongside presets, which each use their own main model.

When updating from upstream, keep presets inside the Pi provider and keep the
per-process overlay; do not switch presets by writing omp's global config. Keep
short-lived launches on `PI_OFFLINE` rather than `--offline` while omp rejects the flag.
Remove this if Pi or omp exposes presets over RPC, or if upstream adds OhMyPi
support.
