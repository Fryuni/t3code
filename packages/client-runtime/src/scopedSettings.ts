import type { ServerConfig } from "@t3tools/contracts/server";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import {
  isNullableProjectSettingsOverride,
  PROJECT_SCOPED_SERVER_SETTING_KEYS,
  type ProjectScopedServerSettingKey,
  type ProjectSettingsOverrides,
  type ServerSettings,
  type ServerSettingsPatch,
} from "@t3tools/contracts/settings";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import * as Equal from "effect/Equal";

import {
  environmentWorktreeCleanupPatch,
  projectWorktreeCleanupOverride,
} from "./worktreeCleanupSettings.ts";

const MODEL_SELECTION_KEYS: ReadonlySet<string> = new Set<ProjectScopedServerSettingKey>([
  "defaultModelSelection",
  "sourceControlWriterModelSelection",
  "reviewGuideModelSelection",
  "textGenerationModelSelection",
]);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A project's overrides with `patch` applied. Overrides store whole objects, so a patch of some
 * fields is completed from what the project uses now.
 */
export function patchProjectOverrides(
  settings: ServerSettings,
  projectId: ProjectId,
  patch: ServerSettingsPatch,
): ProjectSettingsOverrides {
  const effective = resolveProjectSettings(settings, projectId).settings;
  const next: Record<string, unknown> = { ...settings.projectSettingsOverrides[projectId] };
  for (const [key, value] of Object.entries<unknown>(patch)) {
    if (key === "worktreeCleanup" && patch.worktreeCleanup != null) {
      next[key] = projectWorktreeCleanupOverride(settings, projectId, patch.worktreeCleanup);
      continue;
    }
    // Inherit sends null; remove overrides whose keys cannot store null.
    if (
      value === null &&
      !isNullableProjectSettingsOverride(key as ProjectScopedServerSettingKey)
    ) {
      delete next[key];
      continue;
    }
    const base: unknown = effective[key as keyof ServerSettings];
    if (!isPlainObject(value) || !isPlainObject(base)) {
      next[key] = value;
      continue;
    }
    // A new model must not inherit the previous model's options.
    next[key] =
      MODEL_SELECTION_KEYS.has(key) && (value.instanceId !== undefined || value.model !== undefined)
        ? { instanceId: base.instanceId, model: base.model, ...value }
        : { ...base, ...value };
  }
  return next as ProjectSettingsOverrides;
}

interface MobileSettingsTarget {
  readonly projectId: ProjectId | null;
  readonly environment: {
    readonly environmentId: EnvironmentId;
    readonly serverConfig: Pick<ServerConfig, "settings" | "environment">;
  };
}

export function supportsProjectBaseBranch({ environment }: MobileSettingsTarget) {
  return environment.serverConfig.environment.capabilities.projectSettingsOverrides === true;
}

export function uniformProjectBaseBranch(targets: readonly MobileSettingsTarget[]) {
  const branch = ({ projectId, environment }: MobileSettingsTarget) =>
    projectId === null
      ? ""
      : (environment.serverConfig.settings.projectSettingsOverrides[projectId]
          ?.defaultThreadBaseBranch ?? "");
  const first = targets[0] ? branch(targets[0]) : "";
  return targets.every((target) => branch(target) === first) ? first : null;
}

export function withProjectBaseBranch(current: ProjectSettingsOverrides, branch: string | null) {
  const trimmed = branch?.trim();
  const { defaultThreadBaseBranch: _previous, ...rest } = current;
  if (trimmed) return { ...rest, defaultThreadBaseBranch: trimmed };
  return Object.keys(rest).length === 0 ? null : rest;
}

export function planMobileScopedSettingsPatch(
  targets: readonly MobileSettingsTarget[],
  projectSelected: boolean,
  {
    defaultThreadBaseBranch,
    ...patch
  }: ServerSettingsPatch & { readonly defaultThreadBaseBranch?: string },
): ReadonlyArray<{ readonly environmentId: EnvironmentId; readonly patch: ServerSettingsPatch }> {
  if (!projectSelected) {
    if (defaultThreadBaseBranch !== undefined) return [];
    return targets.map((target) => ({
      environmentId: target.environment.environmentId,
      patch: environmentWorktreeCleanupPatch(target.environment.serverConfig.settings, patch),
    }));
  }
  if (
    Object.keys(patch).some(
      (key) => !PROJECT_SCOPED_SERVER_SETTING_KEYS.includes(key as ProjectScopedServerSettingKey),
    )
  )
    return [];
  const writes = new Map<EnvironmentId, Record<string, ProjectSettingsOverrides | null>>();
  for (const target of targets) {
    const { environment, projectId } = target;
    if (projectId === null) continue;
    if (defaultThreadBaseBranch !== undefined && !supportsProjectBaseBranch(target)) continue;
    const overrides = writes.get(environment.environmentId) ?? {};
    const next = patchProjectOverrides(environment.serverConfig.settings, projectId, patch);
    overrides[projectId] =
      defaultThreadBaseBranch === undefined
        ? next
        : withProjectBaseBranch(next, defaultThreadBaseBranch);
    writes.set(environment.environmentId, overrides);
  }
  return [...writes].map(([environmentId, projectSettingsOverrides]) => ({
    environmentId,
    patch: { projectSettingsOverrides },
  }));
}

export function scopedSettingsAreMixed(
  targets: readonly { readonly settings: ServerSettings }[],
  keys: readonly (keyof ServerSettings)[],
): boolean {
  const first = targets[0];
  return (
    first !== undefined &&
    targets.some((candidate) =>
      keys.some((key) => !Equal.equals(first.settings[key], candidate.settings[key])),
    )
  );
}

interface ScopedWrite {
  readonly environmentId: EnvironmentId;
  readonly patch: ServerSettingsPatch;
}

/** What `plan` sends to one environment once its settings are `settings`; `write` is the first plan. */
export function replanScopedWrite<
  Target extends {
    readonly environment: {
      readonly environmentId: EnvironmentId;
      readonly serverConfig: { readonly settings: ServerSettings };
    };
  },
>(
  targets: readonly Target[],
  plan: (targets: readonly Target[]) => readonly ScopedWrite[],
  write: ScopedWrite,
  settings: ServerSettings | null,
): ServerSettingsPatch {
  if (settings === null) return write.patch;
  const current = targets.map((target) =>
    target.environment.environmentId === write.environmentId
      ? {
          ...target,
          environment: {
            ...target.environment,
            serverConfig: { ...target.environment.serverConfig, settings },
          },
        }
      : target,
  );
  return (
    plan(current).find((next) => next.environmentId === write.environmentId)?.patch ?? write.patch
  );
}
