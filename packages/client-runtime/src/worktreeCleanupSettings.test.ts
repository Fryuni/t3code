import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts/settings";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import { resolveWorktreeCleanup } from "@t3tools/shared/projectSettings";
import { expect, it } from "vite-plus/test";

import {
  describeWorktreeCleanup,
  worktreeKeepPatch,
  environmentWorktreeCleanupPatch,
  projectWorktreeCleanupOverride,
} from "./worktreeCleanupSettings.ts";

it("changes one cleanup rule and keeps the others in effect", () => {
  const settings: ServerSettings = {
    ...DEFAULT_SERVER_SETTINGS,
    storageCleanup: { ...DEFAULT_SERVER_SETTINGS.storageCleanup, worktreeAfterDays: 3 },
    worktreeCleanup: {
      mode: "custom",
      rules: { ...resolveWorktreeCleanup(DEFAULT_SERVER_SETTINGS, null), worktreeAfterDays: 30 },
    },
  };

  // Another client changed a rule since these settings were read.
  const current: ServerSettings = {
    ...settings,
    worktreeCleanup: {
      mode: "custom",
      rules: { ...resolveWorktreeCleanup(settings, null), worktreeAfterDays: 7 },
    },
  };
  const saved = applyServerSettingsPatch(
    current,
    environmentWorktreeCleanupPatch(settings, { storageCleanup: { worktreeOnMerge: true } }),
  );
  expect(resolveWorktreeCleanup(saved, null)).toMatchObject({
    worktreeAfterDays: 7,
    worktreeOnMerge: true,
  });
  expect(
    projectWorktreeCleanupOverride(settings, ProjectId.make("project"), {
      mode: "custom",
      rules: { worktreeOnDelete: true },
    }),
  ).toMatchObject({ rules: { worktreeAfterDays: 30, worktreeOnDelete: true } });
});

it("offers discarding local changes only when every machine supports it, and can undo it", () => {
  const target = {
    projectId: null,
    settings: DEFAULT_SERVER_SETTINGS,
    sources: { worktreeCleanup: "environment" },
    capabilities: { repositoryIdentity: true, storageCleanup: true, storageCleanupRun: true },
  } as const;
  const capable = {
    ...target,
    capabilities: { ...target.capabilities, worktreeDiscardLocalChanges: true },
  };
  const discard = {
    ...capable,
    settings: applyServerSettingsPatch(target.settings, {
      storageCleanup: worktreeKeepPatch("never"),
    }),
  };
  expect(describeWorktreeCleanup([discard])?.keepWhen).toBe("never");
  const mixed = describeWorktreeCleanup([discard, target]);
  expect(mixed?.keepWhen).toBeNull();
  expect(mixed?.keepChoices.map(({ id }) => id)).not.toContain("never");
  const restored = applyServerSettingsPatch(discard.settings, {
    storageCleanup: worktreeKeepPatch("any-local-files"),
  });
  expect(describeWorktreeCleanup([{ ...capable, settings: restored }])?.keepWhen).toBe(
    "any-local-files",
  );
});
