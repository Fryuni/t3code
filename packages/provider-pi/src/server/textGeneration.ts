import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { TextGenerationError } from "@t3tools/contracts/git";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { getModelSelectionStringOptionValue } from "@t3tools/shared/model";
import {
  brokenVersionDetail,
  noCompatibilityPolicy,
  type ProviderCompatibilityLookup,
} from "@t3tools/provider-core/server/compatibility";
import { parseGenericCliVersion } from "@t3tools/provider-core/server/snapshotProbe";
import type { PiSettings } from "../settings.ts";

import { makePiRpcConnection, piRecordField, piRecordString, resolvePiModelSlug } from "./rpc.ts";
import { buildPiTextGenerationLaunch, resolvePiLaunchArgs } from "./mcpInjection.ts";
import {
  parseOmpModelSelector,
  piModelInventorySlugs,
  piPresetNameFromSlug,
  readOmpModelPresets,
} from "./presets.ts";
import * as TextGenerationOperations from "@t3tools/provider-core/server/textGenerationOperations";
import { isPiThinkingLevel } from "./modelCapabilities.ts";
import { runPiVersionCommand } from "./status.ts";

const PI_TIMEOUT_MS = 180_000;

const isTextGenerationError = Schema.is(TextGenerationError);

// Pi's `errorMessage` is the provider's raw response text and can echo
// credentials, so only a leading HTTP status reaches the error detail.
const piTurnErrorDetail = (errorMessage: string | undefined) => {
  const status = errorMessage?.match(/^([45]\d\d)\b/)?.[1];
  return status === undefined
    ? "Pi could not generate text: the model provider reported an error."
    : `Pi could not generate text: the model provider returned HTTP ${status}.`;
};

export const makePiTextGeneration = Effect.fn("makePiTextGeneration")(function* (
  piSettings: PiSettings,
  environment: NodeJS.ProcessEnv = process.env,
  compatibility: ProviderCompatibilityLookup = noCompatibilityPolicy,
) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const fileSystem = yield* FileSystem.FileSystem;

  const resolvePresetMainModel = Effect.fnUntraced(function* (
    operation: TextGenerationError["operation"],
    cwd: string,
    launchArgs: ReadonlyArray<string>,
    presetName: string,
    inventory: unknown,
  ) {
    const presets = yield* readOmpModelPresets({
      binaryPath: piSettings.binaryPath || "pi",
      environment,
      cwd,
      launchArgs,
    }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.mapError(
        (cause) => new TextGenerationError({ operation, detail: cause.message, cause }),
      ),
    );
    const preset = presets.find((candidate) => candidate.name === presetName);
    if (preset === undefined) {
      return yield* new TextGenerationError({
        operation,
        detail: `OhMyPi model preset '${presetName}' was not found or is malformed.`,
      });
    }
    const selector = preset.modelRoles.default ?? "";
    const knownModels = piModelInventorySlugs(inventory);
    const parsed = parseOmpModelSelector(selector, knownModels);
    if (parsed === null) {
      return yield* new TextGenerationError({
        operation,
        detail: `OhMyPi preset '${presetName}' main model '${selector}' must use provider/model format.`,
      });
    }
    return `${parsed.provider}/${parsed.modelId}`;
  });

  const runPiJson: TextGenerationOperations.Runner = Effect.fn("PiTextGeneration.runPiJson")(
    function* (request) {
      const { operation, cwd, prompt, modelSelection } = request;
      const thinking = getModelSelectionStringOptionValue(modelSelection, "thinking");
      if (thinking !== undefined && isPiThinkingLevel(thinking)) {
        const output = yield* runPiVersionCommand(piSettings, environment, cwd).pipe(
          Effect.timeoutOption(4_000),
          Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
        );
        const version =
          Option.isSome(output) && output.value.code === 0
            ? parseGenericCliVersion(`${output.value.stdout}\n${output.value.stderr}`)
            : null;
        const broken =
          version === null
            ? "T3 Code could not determine the Pi version. Update Pi and try again."
            : brokenVersionDetail({
                name: "Pi",
                version,
                advisory: yield* compatibility(ProviderDriverKind.make("pi"), version),
              });
        if (broken !== undefined) {
          return yield* new TextGenerationError({ operation, detail: broken });
        }
      }

      const resolvedLaunchArgs = resolvePiLaunchArgs(piSettings.launchArgs);
      if (!resolvedLaunchArgs.ok) {
        return yield* new TextGenerationError({
          operation,
          detail: resolvedLaunchArgs.message,
        });
      }
      const launch = yield* buildPiTextGenerationLaunch(
        resolvedLaunchArgs.args,
        environment,
        piSettings.textGenerationExtensionPath,
      ).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));
      if (launch === null) {
        return yield* new TextGenerationError({
          operation,
          detail:
            "Pi's text generation extension must point to an existing file on this environment.",
        });
      }
      const connection = yield* makePiRpcConnection({
        command: piSettings.binaryPath || "pi",
        args: launch.args,
        cwd,
        env: launch.env,
        rejectInteractiveRequests: true,
      }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

      // Text generation runs one prompt with no subagents, so a preset only contributes its main model.
      const presetName = piPresetNameFromSlug(modelSelection.model);
      const inventory =
        presetName === undefined && modelSelection.model === "default"
          ? undefined
          : yield* connection
              .request({ type: "get_available_models" })
              .pipe(Effect.orElseSucceed(() => undefined));
      const model =
        presetName === undefined
          ? modelSelection.model
          : yield* resolvePresetMainModel(
              operation,
              cwd,
              resolvedLaunchArgs.args,
              presetName,
              inventory,
            );
      if (model !== "default") {
        // Reject unusable custom slugs; silently using Pi's default would misreport the requested model.
        const parsed = resolvePiModelSlug(model, piRecordField(inventory, "models"));
        if (parsed === null) {
          return yield* new TextGenerationError({
            operation,
            detail: `Pi model '${model}' must use provider/model format.`,
          });
        }
        yield* connection
          .request({ type: "set_model", provider: parsed.provider, modelId: parsed.modelId })
          .pipe(
            Effect.mapError((error) =>
              error._tag === "PiRpcError" && error.operation === "set_model"
                ? new TextGenerationError({
                    operation,
                    detail:
                      `Pi rejected model '${model}': ${error.detail ?? "unknown error"}. ` +
                      "If a trusted Pi extension provides this model, check the Text generation extension path in Pi settings. Otherwise, pick a built-in model or one defined in Pi's models.json.",
                    cause: error,
                  })
                : error,
            ),
          );
      }

      if (thinking !== undefined && isPiThinkingLevel(thinking)) {
        // Pi rejects xhigh/max for models without a thinkingLevelMap entry; a stale saved
        // level falls back to Pi's default instead of failing the whole generation.
        yield* connection
          .request({ type: "set_thinking_level", level: thinking })
          .pipe(Effect.catchTags({ PiRpcError: () => Effect.void }));
      }

      yield* connection.request({ type: "prompt", message: prompt });
      // Provider failures (bad key, rate limit, 5xx) arrive on the assistant
      // `message_end`. Keep only the latest, since Pi can retry and still answer.
      let turnError: string | undefined;
      while (true) {
        const event = yield* Queue.take(connection.events);
        if (event["type"] === "agent_settled") break;
        const message = event["message"];
        if (event["type"] === "message_end" && piRecordString(message, "role") === "assistant") {
          turnError =
            piRecordString(message, "stopReason") === "error"
              ? piTurnErrorDetail(piRecordString(message, "errorMessage"))
              : undefined;
        }
      }
      if (turnError !== undefined) {
        return yield* new TextGenerationError({ operation, detail: turnError });
      }
      const data = yield* connection.request({ type: "get_last_assistant_text" });
      const text =
        typeof data === "object" &&
        data !== null &&
        typeof (data as { text?: unknown }).text === "string"
          ? (data as { text: string }).text.trim()
          : "";
      if (!text) {
        return yield* new TextGenerationError({
          operation,
          detail: "Pi returned empty output.",
        });
      }
      return yield* TextGenerationOperations.decodeJsonReply(request, "Pi", text);
    },
    (effect, request) => {
      const { operation } = request;
      return effect.pipe(
        Effect.timeoutOption(PI_TIMEOUT_MS),
        Effect.flatMap(
          Option.match({
            onNone: () =>
              Effect.fail(new TextGenerationError({ operation, detail: "Pi request timed out." })),
            onSome: (value) => Effect.succeed(value),
          }),
        ),
        Effect.mapError((cause) =>
          isTextGenerationError(cause)
            ? cause
            : new TextGenerationError({
                operation,
                detail:
                  cause._tag === "PiRpcError" && cause.operation === "extension_ui_request"
                    ? "A Pi extension requested interactive input. Use an extension that runs without prompts for text generation."
                    : "Pi text generation failed.",
                cause,
              }),
        ),
        Effect.scoped,
      );
    },
  );

  return TextGenerationOperations.fromRunner(
    "PiTextGeneration",
    TextGenerationOperations.withoutInvestigation("Pi", runPiJson),
  );
});
