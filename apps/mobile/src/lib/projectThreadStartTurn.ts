import { CommandId, MessageId, ThreadId, type ProjectId } from "@t3tools/contracts/baseSchemas";
import type { ChatAttachment } from "@t3tools/contracts/chatAttachment";
import type { OrchestrationMessageContext } from "@t3tools/contracts/composerContext";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import type { ProviderInteractionMode, RuntimeMode } from "@t3tools/contracts/providerPolicy";
import {
  deriveThreadTitleSeed,
  parseSetupMessageId,
  setupMessageId,
  threadTitleTextFromPrompt,
} from "@t3tools/client-runtime/operations";
import { splitsSurrogatePair } from "@t3tools/shared/assistantCitations";
import { graphemeCutIndex, trimCutPrefix } from "@t3tools/shared/String";
import { mSource, msg, plural, part } from "gt-react-native";

import type { MessageResolver } from "../i18n/messages";
import type { UploadedMobileAttachment } from "./attachmentUpload";

export interface ProjectThreadStartTurnSpec {
  readonly projectId: ProjectId;
  readonly projectCwd: string;
  readonly threadId: string;
  readonly commandId: string;
  readonly messageId: string;
  readonly createdAt: string;
  readonly text: string;
  readonly titleText?: string;
  /** Sent in order before `text`; needs the server's `threadLaunchSetupMessages`. */
  readonly setupCommands?: ReadonlyArray<string>;
  readonly context?: OrchestrationMessageContext;
  readonly uploadedAttachments: ReadonlyArray<UploadedMobileAttachment | ChatAttachment>;
  readonly modelSelection: ModelSelection;
  readonly runtimeMode: RuntimeMode;
  readonly interactionMode: ProviderInteractionMode;
  readonly workspaceMode: "local" | "worktree";
  readonly branch: string | null;
  readonly worktreePath: string | null;
  /** Ignored when checking out an existing branch, which keeps its current commit. */
  readonly startFromOrigin: boolean;
  /** False checks out `branch` itself in the new worktree. Absent creates a branch. */
  readonly createNewBranch?: boolean;
  /** Tracked repositories a new worktree takes, by path; absent leaves the choice to the server. */
  readonly worktreeRepositories?: ReadonlyArray<string>;
  readonly captain?: boolean;
  /** The group the new thread starts in. */
  readonly group?: ThreadGroup;
}

export function buildProjectThreadStartTurnInput(
  spec: ProjectThreadStartTurnSpec,
  resolve: MessageResolver = mSource,
) {
  const title = deriveThreadTitleSeed(
    { text: spec.titleText ?? spec.text, attachments: spec.uploadedAttachments },
    resolve,
  );
  const isWorktree = spec.workspaceMode === "worktree";
  return {
    commandId: CommandId.make(spec.commandId),
    creationSource: "mobile" as const,
    threadId: ThreadId.make(spec.threadId),
    message: {
      messageId: MessageId.make(spec.messageId),
      role: "user" as const,
      text: spec.text,
      ...(spec.context ? { context: spec.context } : {}),
      attachments: spec.uploadedAttachments,
    },
    modelSelection: spec.modelSelection,
    titleSeed: title,
    runtimeMode: spec.runtimeMode,
    interactionMode: spec.interactionMode,
    bootstrap: {
      createThread: {
        projectId: spec.projectId,
        title,
        modelSelection: spec.modelSelection,
        runtimeMode: spec.runtimeMode,
        interactionMode: spec.interactionMode,
        branch: spec.branch,
        worktreePath: isWorktree ? null : spec.worktreePath,
        createdAt: spec.createdAt,
        ...(spec.captain ? { captain: true } : {}),
        ...(spec.group ? { group: spec.group } : {}),
      },
      ...(isWorktree
        ? {
            prepareWorktree: {
              projectCwd: spec.projectCwd,
              // The launch needs a base ref; the server ignores it for a plain project folder.
              baseBranch: spec.branch ?? "HEAD",
              ...(spec.createNewBranch === false
                ? { createBranch: false }
                : spec.startFromOrigin
                  ? { startFromOrigin: true }
                  : {}),
              ...(spec.worktreeRepositories === undefined
                ? {}
                : { repositories: spec.worktreeRepositories.map((path) => ({ path })) }),
            },
            runSetupScript: true,
          }
        : {}),
      ...(spec.setupCommands?.length
        ? {
            setupMessages: spec.setupCommands.map((text, index) => ({
              messageId: setupMessageId(spec.messageId, index),
              text,
            })),
          }
        : {}),
    },
    createdAt: spec.createdAt,
  };
}

export function deriveThreadTitleFromPrompt(
  value: string,
  resolve: MessageResolver = mSource,
): string {
  const title = threadTitleTextFromPrompt(value, resolve) || resolve(msg("New thread"));
  if (title.length <= 72) return title;
  const characters = Array.from(title.slice(0, 71));
  const cut = Array.from(title.slice(0, splitsSurrogatePair(title, 69) ? 68 : 69)).length;
  const end = graphemeCutIndex(characters, cut);
  return `${trimCutPrefix(characters.slice(0, end).join(""), characters[end] ?? "")}...`;
}

/**
 * The launch to resend when worktree setup is abandoned: its setup commands in order and its
 * prompt, minus any the user removed from the queue. A thread without setup messages resends
 * its first user message, as before.
 */
export function resolveLaunchResend<
  Message extends { readonly id: string; readonly role: string; readonly text: string },
>(input: {
  readonly messages: ReadonlyArray<Message>;
  readonly runs: ReadonlyArray<{
    readonly ordinal: number;
    readonly userMessageId: string | null;
    readonly status: string;
  }>;
}): { readonly setupCommands: ReadonlyArray<string>; readonly prompt: Message } | null {
  const userMessages = input.messages.filter((message) => message.role === "user");
  // The launch is anchored on the thread's first run, whose message a setup launch gives a
  // setup id.
  const firstRunMessageId = [...input.runs].sort((left, right) => left.ordinal - right.ordinal)[0]
    ?.userMessageId;
  const first = userMessages.find((message) => message.id === firstRunMessageId) ?? userMessages[0];
  const launchPromptId =
    first === undefined ? undefined : parseSetupMessageId(first.id)?.promptMessageId;
  if (first === undefined || launchPromptId === undefined) {
    return first === undefined ? null : { setupCommands: [], prompt: first };
  }
  // Snapshots can omit removed queue messages entirely, so setup ids need not be contiguous.
  const setup = userMessages.flatMap((message) => {
    const parsed = parseSetupMessageId(message.id);
    return parsed === null ? [] : [{ ...parsed, message }];
  });
  const removed = new Set(
    input.runs.flatMap((run) => (run.status === "cancelled" ? [run.userMessageId] : [])),
  );
  const launch = [
    ...setup
      .filter((entry) => entry.promptMessageId === launchPromptId)
      .sort((left, right) => left.index - right.index)
      .map((entry) => entry.message),
    ...userMessages.filter((message) => message.id === launchPromptId),
  ].filter((message) => !removed.has(message.id));
  const prompt = launch.pop();
  return prompt === undefined
    ? null
    : { setupCommands: launch.map((message) => message.text), prompt };
}

/** Titles a new task the server has not created yet; one with only attachments shows their count. */
export function deriveUnsentThreadTitle(
  input: { readonly text: string; readonly attachments: ReadonlyArray<unknown> },
  resolve: MessageResolver = mSource,
): string {
  if (input.text.trim().length > 0 || input.attachments.length === 0) {
    return deriveThreadTitleFromPrompt(input.text, resolve);
  }
  return resolve(
    msg`${plural(
      { count: input.attachments.length },
      {
        one: part`${{ count: input.attachments.length }} attachment`,
        other: part`${{ count: input.attachments.length }} attachments`,
      },
    )}`,
  );
}
