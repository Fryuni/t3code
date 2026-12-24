import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  ProviderDriverKind,
  type ProviderInstanceConfig,
  ProviderInstanceId,
} from "@t3tools/contracts/providerInstance";
import {
  DEFAULT_SERVER_SETTINGS,
  DEFAULT_UNIFIED_SETTINGS,
  type ServerSettings,
} from "@t3tools/contracts/settings";
import { describe, expect, it } from "vite-plus/test";
import {
  autoSettleDaysField,
  type AutoSettleDaysField,
  commitAutoSettleDaysField,
  editAutoSettleDaysField,
  isPendingProviderSyncCurrent,
  planProviderInstanceSync,
  sendPendingProviderSync,
  settlePendingProviderSync,
  syncAutoSettleDaysField,
} from "./SettingsPanels.logic";

describe("planProviderInstanceSync", () => {
  const codex = ProviderDriverKind.make("codex");
  const codexId = ProviderInstanceId.make("codex");
  const target = (
    environmentId: string,
    providerInstances: Record<string, ProviderInstanceConfig>,
    textGenerationModelSelection = DEFAULT_SERVER_SETTINGS.textGenerationModelSelection,
  ) => ({
    environmentId: EnvironmentId.make(environmentId),
    settings: {
      providerInstances: providerInstances as ServerSettings["providerInstances"],
      textGenerationModelSelection,
    },
  });

  it("copies only the changed fields onto each environment's own instance", () => {
    const previous = { driver: codex, config: { binaryPath: "/a/codex", customModels: [] } };
    const next = {
      driver: codex,
      displayName: "Work",
      config: { binaryPath: "/a/codex", customModels: [{ slug: "gpt-x", name: "GPT X" }] },
    };
    const writes = planProviderInstanceSync({
      instanceId: codexId,
      previous,
      next,
      targets: [
        target("laptop", {
          codex: { driver: codex, config: { binaryPath: "/b/codex", homePath: "/b/home" } },
        }),
        // The default slot exists without explicit config.
        target("server", {}),
      ],
    });
    expect(writes.map(({ environmentId, instance }) => [environmentId, instance])).toEqual([
      [
        "laptop",
        {
          driver: codex,
          displayName: "Work",
          config: {
            binaryPath: "/b/codex",
            homePath: "/b/home",
            customModels: [{ slug: "gpt-x", name: "GPT X" }],
          },
        },
      ],
      [
        "server",
        {
          driver: codex,
          displayName: "Work",
          config: { customModels: [{ slug: "gpt-x", name: "GPT X" }] },
        },
      ],
    ]);
  });

  it("skips environments without the instance, with another driver, or already matching", () => {
    const work = ProviderInstanceId.make("codex-work");
    const next = { driver: codex, displayName: "Work" };
    expect(
      planProviderInstanceSync({
        instanceId: work,
        previous: { driver: codex },
        next,
        targets: [
          target("missing", {}),
          target("other-driver", {
            "codex-work": { driver: ProviderDriverKind.make("claudeAgent") },
          }),
          target("same", { "codex-work": next }),
        ],
      }),
    ).toEqual([]);
  });

  it("clears only the source's fields when the edit drops its whole config", () => {
    const writes = planProviderInstanceSync({
      instanceId: codexId,
      previous: { driver: codex, config: { binaryPath: "/a/codex" } },
      next: { driver: codex },
      targets: [
        target("laptop", {
          codex: { driver: codex, config: { binaryPath: "/b/codex", homePath: "/b/home" } },
        }),
      ],
    });
    expect(writes.map(({ instance }) => instance)).toEqual([
      { driver: codex, config: { homePath: "/b/home" } },
    ]);
  });

  it("applies environment variable edits by name, keeping the target's own", () => {
    const variable = (name: string, value: string, sensitive = false) => ({
      name,
      value,
      sensitive,
    });
    const writes = planProviderInstanceSync({
      instanceId: codexId,
      previous: { driver: codex, environment: [variable("A", "1"), variable("B", "1")] },
      next: { driver: codex, environment: [variable("A", "2"), variable("C", "1")] },
      targets: [
        target("laptop", {
          codex: {
            driver: codex,
            environment: [
              variable("KEY", "", true),
              variable("A", "local"),
              variable("B", "local"),
            ],
          },
        }),
      ],
    });
    expect(writes.map(({ instance }) => instance.environment)).toEqual([
      [variable("KEY", "", true), variable("A", "2"), variable("C", "1")],
    ]);
  });

  it("removes a cleared field and resets text generation that used a now-disabled instance", () => {
    const writes = planProviderInstanceSync({
      instanceId: codexId,
      previous: { driver: codex, displayName: "Work", enabled: true },
      next: { driver: codex, enabled: false },
      targets: [
        target(
          "laptop",
          { codex: { driver: codex, displayName: "Work", accentColor: "#f00" } },
          { instanceId: codexId, model: "gpt-x" },
        ),
      ],
    });
    expect(writes).toEqual([
      {
        environmentId: "laptop",
        instance: { driver: codex, accentColor: "#f00", enabled: false },
        patch: {
          textGenerationModelSelection: DEFAULT_UNIFIED_SETTINGS.textGenerationModelSelection,
        },
      },
    ]);
  });
});

describe("pending provider sync", () => {
  const codex = ProviderDriverKind.make("codex");
  const id = ProviderInstanceId.make("codex");
  const settingsWith = (displayName?: string) => ({
    providerInstances: {
      [id]: displayName === undefined ? { driver: codex } : { driver: codex, displayName },
    } as ServerSettings["providerInstances"],
  });
  const named = (displayName: string): ProviderInstanceConfig => ({ driver: codex, displayName });

  it("stays the basis after the reply until the echo arrives", () => {
    const before = settingsWith();
    const sent = named("A");
    const sending = sendPendingProviderSync(undefined, sent);
    expect(isPendingProviderSyncCurrent(sending, id, before)).toBe(false);
    const settled = settlePendingProviderSync({
      pending: sending,
      instanceId: id,
      sent,
      reply: settingsWith("A"),
      latest: before,
    })!;
    expect(isPendingProviderSyncCurrent(settled, id, before)).toBe(false);
    expect(isPendingProviderSyncCurrent(settled, id, settingsWith("A"))).toBe(true);
  });

  it("is current right away when the echo arrived before the reply", () => {
    const echoed = settingsWith("A");
    const sent = named("A");
    const settled = settlePendingProviderSync({
      pending: sendPendingProviderSync(undefined, sent),
      instanceId: id,
      sent,
      reply: settingsWith("A"),
      latest: echoed,
    })!;
    expect(isPendingProviderSyncCurrent(settled, id, echoed)).toBe(true);
  });

  it("keeps the second edit when the first echo lands before the second reply", () => {
    const first = named("A");
    const second = named("B");
    let pending = sendPendingProviderSync(undefined, first);
    pending = sendPendingProviderSync(pending, second);
    const echoOfFirst = settingsWith("A");
    pending = settlePendingProviderSync({
      pending,
      instanceId: id,
      sent: first,
      reply: echoOfFirst,
      latest: echoOfFirst,
    })!;
    expect(pending.instance).toBe(second);
    pending = settlePendingProviderSync({
      pending,
      instanceId: id,
      sent: second,
      reply: settingsWith("B"),
      latest: echoOfFirst,
    })!;
    expect(pending.instance).toEqual(second);
    expect(isPendingProviderSyncCurrent(pending, id, echoOfFirst)).toBe(false);
    expect(isPendingProviderSyncCurrent(pending, id, settingsWith("B"))).toBe(true);
  });

  it("keeps the later edit when an earlier write fails while it is in flight", () => {
    const first = named("A");
    const second = named("B");
    const pending = settlePendingProviderSync({
      pending: sendPendingProviderSync(sendPendingProviderSync(undefined, first), second),
      instanceId: id,
      sent: first,
      reply: null,
      latest: settingsWith(),
    });
    expect(pending).toMatchObject({ instance: second, inFlight: 1 });
  });

  it("drops a failed last write, since nothing will be echoed", () => {
    const sent = named("A");
    expect(
      settlePendingProviderSync({
        pending: sendPendingProviderSync(undefined, sent),
        instanceId: id,
        sent,
        reply: null,
        latest: settingsWith(),
      }),
    ).toBeUndefined();
  });
});

describe("auto-settle days field", () => {
  const type = (field: AutoSettleDaysField, ...drafts: string[]) =>
    drafts.reduce(editAutoSettleDaysField, field);

  it("saves only the finished edit, never a value typed on the way", () => {
    const typed = type(autoSettleDaysField(14), "1", "", "3", "30");
    expect(typed.pending).toBeNull();

    const committed = commitAutoSettleDaysField(typed);
    expect(committed.submit).toBe(30);
    expect(commitAutoSettleDaysField(committed.field).submit).toBeNull();

    const confirmed = syncAutoSettleDaysField(committed.field, 30);
    expect(confirmed).toMatchObject({ saved: 30, draft: "30", pending: null });
  });

  it.each(["0", "91"])("restores the saved value for %j", (draft) => {
    const committed = commitAutoSettleDaysField(type(autoSettleDaysField(14), draft));
    expect(committed.submit).toBeNull();
    expect(committed.field.draft).toBe("14");
  });
});
