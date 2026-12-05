import { describe, expect, it } from "vite-plus/test";
import * as Schema from "effect/Schema";

import {
  OrchestratorMcpScheduleTaskInput,
  OrchestratorMcpUpdateScheduledTaskInput,
} from "./orchestratorMcp.ts";

const decodeScheduleTaskInput = Schema.decodeUnknownSync(OrchestratorMcpScheduleTaskInput);
const decodeUpdateScheduledTaskInput = Schema.decodeUnknownSync(
  OrchestratorMcpUpdateScheduledTaskInput,
);

describe("orchestrator MCP contracts", () => {
  it("decodes scheduled task targets in canonical and shorthand shapes", () => {
    const scheduled = decodeScheduleTaskInput({
      prompt: "Check in.",
      schedule: { type: "interval", everyMs: 60_000 },
      target: { options: { reasoning: "low" } },
    });
    const updated = decodeUpdateScheduledTaskInput({
      scheduledTaskId: "task-1",
      target: { model: "gpt-5.6-luna", options: [{ id: "fastMode", value: true }] },
    });

    expect(scheduled.target).toEqual({ options: [{ id: "reasoning", value: "low" }] });
    expect(updated.target).toEqual({
      model: "gpt-5.6-luna",
      options: [{ id: "fastMode", value: true }],
    });
  });
});
