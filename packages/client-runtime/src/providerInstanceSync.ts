import { rebaseProviderInstance } from "./providerInstanceSaves.ts";
import { withProviderConfig, withProviderEnvironment } from "./providerInstanceSettings.ts";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  defaultInstanceIdForDriver,
  type ProviderInstanceConfig,
  type ProviderInstanceId,
} from "@t3tools/contracts/providerInstance";
import {
  DEFAULT_UNIFIED_SETTINGS,
  resolveProviderInstanceEnabled,
  type ServerSettings,
} from "@t3tools/contracts/settings";
import * as Equal from "effect/Equal";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type EnvironmentVariables = NonNullable<ProviderInstanceConfig["environment"]>;

// By name, so an edit to one variable leaves the target's other variables,
// and the secrets behind them, alone.
function applyChangedVariables(
  target: EnvironmentVariables,
  previous: EnvironmentVariables,
  next: EnvironmentVariables,
): EnvironmentVariables {
  const result = new Map(target.map((variable) => [variable.name, variable]));
  const before = new Map(previous.map((variable) => [variable.name, variable]));
  const after = new Map(next.map((variable) => [variable.name, variable]));
  for (const name of new Set([...before.keys(), ...after.keys()])) {
    const variable = after.get(name);
    if (Equal.equals(before.get(name), variable)) continue;
    if (variable === undefined) result.delete(name);
    else result.set(name, variable);
  }
  return [...result.values()];
}

function applyChangedFields(
  target: ProviderInstanceConfig,
  previous: ProviderInstanceConfig,
  next: ProviderInstanceConfig,
): ProviderInstanceConfig {
  // Rebase the same way as a queued local edit, but keep the target's variable order.
  const { environment: before, ...base } = previous;
  const { environment: after, ...edited } = next;
  let instance = rebaseProviderInstance(base, edited, target);
  if (!Equal.equals(before, after)) {
    instance = withProviderEnvironment(
      instance,
      applyChangedVariables(target.environment ?? [], before ?? [], after ?? []),
    );
  }
  if (
    !Equal.equals(previous.config, next.config) &&
    isPlainObject(instance.config) &&
    Object.keys(instance.config).length === 0
  ) {
    return withProviderConfig(instance, undefined);
  }
  return instance;
}

/**
 * Copies only the fields an instance edit changed onto each environment's own copy, so its paths
 * and saved secrets survive. Environments without the instance, or with another driver under its
 * id, are skipped; a driver's default slot exists everywhere.
 */
export function planProviderInstanceSync(input: {
  readonly instanceId: ProviderInstanceId;
  readonly previous: ProviderInstanceConfig;
  readonly next: ProviderInstanceConfig;
  readonly targets: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly settings: Pick<ServerSettings, "providerInstances" | "textGenerationModelSelection">;
  }>;
}) {
  const { instanceId, previous, next } = input;
  return input.targets.flatMap(({ environmentId, settings }) => {
    const current: ProviderInstanceConfig | undefined = Object.hasOwn(
      settings.providerInstances,
      instanceId,
    )
      ? settings.providerInstances[instanceId]
      : instanceId === defaultInstanceIdForDriver(next.driver)
        ? { driver: next.driver }
        : undefined;
    if (current?.driver !== next.driver) return [];
    const instance = applyChangedFields(current, previous, next);
    if (Equal.equals(instance, current)) return [];
    const disables =
      resolveProviderInstanceEnabled(current) && !resolveProviderInstanceEnabled(instance);
    return [
      {
        environmentId,
        instance,
        patch:
          disables && settings.textGenerationModelSelection.instanceId === instanceId
            ? {
                textGenerationModelSelection: DEFAULT_UNIFIED_SETTINGS.textGenerationModelSelection,
              }
            : {},
      },
    ];
  });
}

type ProviderInstances = Pick<ServerSettings, "providerInstances">;

/**
 * What was last sent to one environment for one instance. A remote may not
 * have echoed an earlier write yet, and the next edit must build on what was
 * sent, or it would undo that write there.
 */
export interface PendingProviderSync {
  readonly instance: ProviderInstanceConfig;
  readonly inFlight: number;
  /** The environment's settings when the last reply arrived; null while in flight. */
  readonly settledOn: ProviderInstances | null;
}

export function sendPendingProviderSync(
  pending: PendingProviderSync | undefined,
  instance: ProviderInstanceConfig,
): PendingProviderSync {
  return { instance, inFlight: (pending?.inFlight ?? 0) + 1, settledOn: null };
}

/**
 * `reply` is the server's settings, or null when the write failed. The reply
 * is redacted as the settings stream sends it, so it replaces what was sent
 * unless a later write already has. A failed last write changed nothing there,
 * so nothing will be echoed.
 */
export function settlePendingProviderSync(input: {
  readonly pending: PendingProviderSync;
  readonly instanceId: ProviderInstanceId;
  readonly sent: ProviderInstanceConfig;
  readonly reply: ProviderInstances | null;
  readonly latest: ProviderInstances | null;
}): PendingProviderSync | undefined {
  const { pending, instanceId, sent, reply, latest } = input;
  const inFlight = pending.inFlight - 1;
  if (inFlight === 0 && reply === null) return undefined;
  return {
    instance:
      reply !== null && pending.instance === sent
        ? (reply.providerInstances[instanceId] ?? sent)
        : pending.instance,
    inFlight,
    settledOn: latest,
  };
}

/**
 * Settings arrive on a stream separate from the reply. A settled write is
 * current once they show the server's copy, or once anything newer than the
 * reply arrives.
 */
export function isPendingProviderSyncCurrent(
  pending: PendingProviderSync,
  instanceId: ProviderInstanceId,
  settings: ProviderInstances,
): boolean {
  return (
    pending.inFlight === 0 &&
    (Equal.equals(settings.providerInstances[instanceId], pending.instance) ||
      settings !== pending.settledOn)
  );
}
