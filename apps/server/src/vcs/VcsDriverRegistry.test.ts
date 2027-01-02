import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { assert, it, describe } from "@effect/vitest";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import * as TaskFolderStore from "../workspace/TaskFolderStore.ts";
import * as SqlitePersistence from "../persistence/Sqlite.ts";
import * as CheckpointStore from "../checkpointing/CheckpointStore.ts";
import * as VcsProcess from "./VcsProcess.ts";
import * as VcsDriverRegistry from "./VcsDriverRegistry.ts";

const processOutput = (stdout: string): VcsProcess.VcsProcessOutput => ({
  exitCode: ChildProcessSpawner.ExitCode(0),
  stdout,
  stderr: "",
  stdoutTruncated: false,
  stderrTruncated: false,
});

const normalizeGitArgs = (args: ReadonlyArray<string>): ReadonlyArray<string> =>
  args[0] === "-C" && args.length >= 2 ? args.slice(2) : args;

const DETECT_COMMAND = "rev-parse --is-inside-work-tree --show-toplevel --git-common-dir";

describe("VcsDriverRegistry", () => {
  const makeDiskBackedLayer = (rootDir: string, calls: string[]) =>
    VcsDriverRegistry.layer.pipe(
      Layer.provide(
        Layer.effect(
          VcsProcess.VcsProcess,
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const path = yield* Path.Path;
            return VcsProcess.VcsProcess.of({
              run: (input) =>
                Effect.gen(function* () {
                  const command = normalizeGitArgs(input.args).join(" ");
                  calls.push(command);
                  let repoDir: string | null = input.cwd;
                  while (repoDir !== null && !(yield* fs.exists(path.join(repoDir, ".git")))) {
                    repoDir = repoDir === rootDir ? null : path.dirname(repoDir);
                  }
                  if (repoDir === null) {
                    return {
                      ...processOutput(""),
                      exitCode: ChildProcessSpawner.ExitCode(128),
                      stderr: "fatal: not a git repository",
                    };
                  }
                  if (command === DETECT_COMMAND) {
                    return processOutput(
                      `true\n${repoDir}\n${path.relative(input.cwd, path.join(repoDir, ".git"))}\n`,
                    );
                  }
                  return processOutput("");
                }).pipe(Effect.orDie),
            });
          }),
        ),
      ),
      Layer.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
    );

  it.live("keeps an enclosing checkout out of a plain task folder", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const vcs = yield* VcsProcess.VcsProcess;
      const registry = yield* VcsDriverRegistry.VcsDriverRegistry;
      const store = yield* TaskFolderStore.TaskFolderStore;
      const outer = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const root = path.join(outer, "task");
      const child = path.join(root, "repo");
      for (const cwd of [outer, child]) {
        yield* fs.makeDirectory(cwd, { recursive: true });
        yield* vcs.run({ operation: "detect.test", command: "git", args: ["init", "-q"], cwd });
      }
      assert.equal((yield* registry.resolve({ cwd: root })).repository.rootPath, outer);
      yield* store.put({
        root,
        projectId: ProjectId.make("owner"),
        projectRoot: outer,
        anchor: null,
        projectPath: root,
        projectIsWorktree: false,
        repositories: [{ repositoryPath: outer, worktreePath: child, name: "repo" }],
      });
      assert.isNull(yield* registry.detect({ cwd: root }));
      assert.isTrue(yield* Effect.isFailure(registry.resolve({ cwd: root })));
      assert.equal((yield* registry.resolve({ cwd: child })).repository.rootPath, child);
    }).pipe(
      Effect.provide(
        VcsDriverRegistry.layer.pipe(
          Layer.provideMerge(
            TaskFolderStore.layer.pipe(Layer.provide(SqlitePersistence.layerMemory)),
          ),
          Layer.provideMerge(VcsProcess.layer),
          Layer.provideMerge(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
        ),
      ),
    ),
  );

  it.effect("reuses a negative lookup until a repository is created in an ancestor", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const repoDir = yield* fs.makeTempDirectoryScoped({ prefix: "t3-vcs-registry-" });
      const cwd = path.join(repoDir, "nested", "work");
      yield* fs.makeDirectory(cwd, { recursive: true });
      const calls: string[] = [];

      yield* Effect.gen(function* () {
        const registry = yield* VcsDriverRegistry.VcsDriverRegistry;
        const checkpointStore = yield* CheckpointStore.CheckpointStore;
        assert.equal(yield* registry.detect({ cwd }), null);
        assert.equal(yield* registry.detect({ cwd }), null);
        assert.equal(yield* checkpointStore.isGitRepository(cwd), false);
        assert.equal(calls.filter((call) => call === DETECT_COMMAND).length, 1);

        yield* fs.makeDirectory(path.join(repoDir, ".git"));

        const [preparation, foreground] = yield* Effect.all(
          [
            registry
              .detect({ cwd })
              .pipe(Effect.provideService(VcsProcess.CheckpointPreparation, true)),
            registry.detect({ cwd, requestedKind: "git" }),
          ],
          { concurrency: "unbounded" },
        );
        assert.equal(preparation?.repository.rootPath, repoDir);
        assert.equal(foreground?.repository.rootPath, repoDir);
        assert.equal((yield* registry.resolve({ cwd })).repository.rootPath, repoDir);
        assert.equal(calls.filter((call) => call === DETECT_COMMAND).length, 3);
      }).pipe(
        Effect.provide(
          CheckpointStore.layer.pipe(Layer.provideMerge(makeDiskBackedLayer(repoDir, calls))),
        ),
      );
    }).pipe(Effect.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))),
  );
});
