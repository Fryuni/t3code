import type { ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ExecutionEnvironmentCapabilities } from "@t3tools/contracts/environment";
import type {
  ServerSettings,
  ServerSettingsPatch,
  WorktreeCleanup,
  WorktreeCleanupRules,
} from "@t3tools/contracts/settings";
import {
  type ProjectSettingSources,
  resolveWorktreeCleanup,
} from "@t3tools/shared/projectSettings";
import { msg, type Msg, part, plural } from "gt-i18n";

/** What cleanup leaves alone. */
export const WORKTREE_KEEP_WHEN: Readonly<
  Record<
    WorktreeCleanupRules["worktreeKeepWhen"] | "never",
    { readonly label: string | Msg; readonly description: string }
  >
> = {
  "any-local-files": {
    label: msg("Any local files"),
    description: msg("Includes ignored files, except node_modules."),
  },
  "uncommitted-changes": {
    label: msg("Uncommitted changes"),
    description: msg("Keeps edits and untracked files. Deletes ignored files, including .env."),
  },
  "tracked-changes": {
    label: msg("Edited tracked files"),
    description: msg("Deletes untracked and ignored files, including .env."),
  },
  never: {
    label: msg({ context: "never keep worktrees with local changes" })`Never`,
    description: msg("Deletes all local changes, including uncommitted edits."),
  },
};

export function effectiveKeepWhen(rules: WorktreeCleanupRules): keyof typeof WORKTREE_KEEP_WHEN {
  return rules.worktreeDiscardLocalChanges ? "never" : rules.worktreeKeepWhen;
}

export function worktreeKeepPatch(choice: keyof typeof WORKTREE_KEEP_WHEN) {
  return choice === "never"
    ? { worktreeDiscardLocalChanges: true }
    : { worktreeKeepWhen: choice, worktreeDiscardLocalChanges: false };
}

const keepChoices = (
  ["any-local-files", "uncommitted-changes", "tracked-changes", "never"] as const
).map((id) => ({
  id,
  title: WORKTREE_KEEP_WHEN[id].label,
  description: WORKTREE_KEEP_WHEN[id].description,
}));

export type WorktreeCleanupAgeRule = "worktreeAfterDays" | "worktreeSettledAfterDays";

const AGE_RULES = {
  worktreeAfterDays: { minimum: 1, choices: [3, 7, 14, 30, 90] },
  worktreeSettledAfterDays: { minimum: 0, choices: [0, 3, 7, 14, 30] },
} as const;
const MAXIMUM_AGE_DAYS = 3650;

/** Off, the usual ages, and the saved one when it is another. */
export function worktreeCleanupAges(
  rule: WorktreeCleanupAgeRule,
  saved: number | null,
): ReadonlyArray<number | null> {
  const days = new Set<number>(AGE_RULES[rule].choices);
  if (saved !== null) days.add(saved);
  return [null, ...[...days].sort((left, right) => left - right)];
}

export function worktreeCleanupAgeLabel(days: number | null): string | Msg {
  if (days === null) return msg({ context: "cleanup rule state" })`Off`;
  if (days === 0) return msg("Right away");
  return msg`${plural(
    { count: days },
    {
      one: part`After ${{ count: days }} day`,
      other: part`After ${{ count: days }} days`,
    },
  )}`;
}

/** The age someone typed, or null when it is not a number of days. */
export function parseWorktreeCleanupAge(rule: WorktreeCleanupAgeRule, text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  return Math.min(MAXIMUM_AGE_DAYS, Math.max(AGE_RULES[rule].minimum, Number(text.trim())));
}

/**
 * An environment that saved its rules as `worktreeCleanup` reads them only from there. It fills in
 * the rules a patch leaves out from its own, so only an edit to switched-off cleanup sends them all.
 */
export function environmentWorktreeCleanupPatch(
  settings: ServerSettings,
  patch: ServerSettingsPatch,
): ServerSettingsPatch {
  const rules = Object.fromEntries(
    Object.entries(patch.storageCleanup ?? {}).filter(([key]) => key.startsWith("worktree")),
  );
  if (settings.worktreeCleanup == null || Object.keys(rules).length === 0) return patch;
  return {
    ...patch,
    worktreeCleanup: {
      mode: "custom",
      rules:
        settings.worktreeCleanup.mode === "custom"
          ? rules
          : { ...resolveWorktreeCleanup(settings, null), ...rules },
    },
  };
}

/** A project's override holds every rule, so an edit to one starts from those in effect. */
export function projectWorktreeCleanupOverride(
  settings: ServerSettings,
  projectId: ProjectId,
  cleanup: NonNullable<ServerSettingsPatch["worktreeCleanup"]>,
): NonNullable<WorktreeCleanup> {
  return cleanup.mode === "custom"
    ? {
        mode: "custom",
        rules: { ...resolveWorktreeCleanup(settings, projectId), ...cleanup.rules },
      }
    : { mode: "off" };
}

/** What the cleanup rows show for the selected environments or checkouts, or null for none. */
export function describeWorktreeCleanup(
  targets: ReadonlyArray<{
    readonly projectId: ProjectId | null;
    readonly settings: ServerSettings;
    readonly sources: Pick<ProjectSettingSources, "worktreeCleanup">;
    readonly capabilities: ExecutionEnvironmentCapabilities | undefined;
  }>,
) {
  const first = targets[0];
  if (first === undefined) return null;
  const modeOf = ({ settings, sources }: (typeof targets)[number]): "inherit" | "off" | "custom" =>
    sources.worktreeCleanup === "project"
      ? (settings.worktreeCleanup?.mode ?? "inherit")
      : "inherit";
  const every = (capability: keyof ExecutionEnvironmentCapabilities) =>
    targets.every(({ capabilities }) => capabilities?.[capability] === true);
  const rules = resolveWorktreeCleanup(first.settings, null);
  const others = targets.slice(1).map(({ settings }) => resolveWorktreeCleanup(settings, null));
  const mode = modeOf(first);
  const keepWhen = effectiveKeepWhen(rules);
  return {
    supported: every(first.projectId === null ? "storageCleanup" : "projectWorktreeCleanup"),
    offersSettled: every("settledWorktreeCleanup"),
    offersKeepWhen: every("storageCleanupRun"),
    keepChoices: every("worktreeDiscardLocalChanges")
      ? keepChoices
      : keepChoices.filter(({ id }) => id !== "never"),
    keepWhen: others.every((other) => effectiveKeepWhen(other) === keepWhen) ? keepWhen : null,
    /** Whether the selected project has rules of its own; null when its checkouts differ. */
    projectMode: targets.every((target) => modeOf(target) === mode) ? mode : null,
    rules,
    isMixed: (rule: keyof WorktreeCleanupRules) =>
      others.some((other) => other[rule] !== rules[rule]),
  };
}
