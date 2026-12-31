import { AuthFilesystemReadScope } from "@t3tools/contracts/auth";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import {
  hasOtherProjects,
  resolveWorktreeRepositorySelection,
  worktreeRepositoryPicker,
  type WorktreeRepositoryChoice,
} from "@t3tools/client-runtime/state/thread-repositories";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { trimAsciiWhitespace } from "@t3tools/contracts/baseSchemas";
import { foldSearchText } from "@t3tools/shared/path";
import { FolderGitIcon } from "lucide-react";
import { T, useGT, useMessages } from "gt-react";
import { Fragment, memo, useEffect, useEffectEvent, useState } from "react";

import { type ComposerThreadTarget, useComposerDraftStore } from "../composerDraftStore";
import { useWorktreeRepositoryChoices } from "../hooks/useWorktreeRepositoryChoices";
import {
  rememberWorktreeRepositories,
  setWorktreeBaseBranch,
  useRememberedWorktreeRepositories,
  useWorktreeBaseBranch,
} from "../worktreeRepositoryChoiceStore";
import { useEnvironmentScope } from "../state/session";
import { useProjects, useServerConfigs } from "../state/entities";
import { filesystemEnvironment } from "../state/filesystem";
import { useEnvironmentQuery } from "../state/query";
import { textDirection } from "../textDirection";
import { cn } from "../lib/utils";
import { ComposerContextLabel } from "./ComposerContextLabel";
import { ComposerControl } from "./chat/ComposerControl";
import { useComposerMenuProps } from "./chat/composerEventScope";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemDetail,
  MenuItemLabel,
  MenuPopup,
  MenuSearchInput,
  MenuSeparator,
  MenuTrigger,
} from "./ui/menu";

/** A checklist this long gets a filter. */
const FILTER_ABOVE_CHOICES = 8;

function matchesFilter(choice: WorktreeRepositoryChoice, filter: string): boolean {
  return (
    foldSearchText(choice.name).includes(filter) ||
    foldSearchText(choice.relativePath ?? choice.repositoryPath).includes(filter)
  );
}

/**
 * Which tracked repositories a new worktree thread gets a worktree of. The choice lives in the
 * draft thread; until the user makes one, the server's default applies.
 */
export const WorktreeRepositoriesControl = memo(function WorktreeRepositoriesControl(props: {
  project: EnvironmentProject;
  draftTarget: ComposerThreadTarget;
  /** A plain project folder has no branch picker of its own, so the base branch is named here. */
  offersBaseBranch: boolean;
}) {
  const baseBranch = useWorktreeBaseBranch(props.project);
  const composerFloatingLayerProps = useComposerMenuProps();
  const { choices, refresh } = useWorktreeRepositoryChoices(props.project);
  const drafted = useComposerDraftStore(
    (store) => store.getDraftThread(props.draftTarget)?.worktreeRepositories,
  );
  // A new draft starts from the project's last choice.
  const chosen = useRememberedWorktreeRepositories(props.project) ?? undefined;
  const effective = drafted ?? chosen;
  const setDraftThreadContext = useComposerDraftStore((store) => store.setDraftThreadContext);
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState(false);
  const { environmentId, id: projectId } = props.project;
  const projects = useProjects();
  const canRead = useEnvironmentScope(environmentId, AuthFilesystemReadScope);
  const canAdd =
    useServerConfigs().get(environmentId)?.environment.capabilities.crossProjectWorktrees ===
      true &&
    canRead &&
    hasOtherProjects(projects, props.project);
  const otherFolders = useEnvironmentQuery(
    open && canAdd
      ? filesystemEnvironment.listFolders({
          environmentId,
          input: { projectId, otherProjects: true },
        })
      : null,
  );
  const gt = useGT();
  const messages = useMessages();
  const noChoice = !canAdd && choices?.length === 0 && !drafted?.length;
  const refreshFolders = useEffectEvent(refresh);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a hidden picker has no menu to open; re-read the folders when it is offered, as a repository may have had its first commit since. The chat view re-reads them when the user returns.
  useEffect(() => {
    if (noChoice) refreshFolders();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- another project's folders are read again even when neither project offers a choice
  }, [noChoice, props.project.environmentId, props.project.id]);

  if (choices === null || noChoice) return null;

  const selection = resolveWorktreeRepositorySelection(
    {
      choices,
      chosen: effective,
      drafted: drafted !== undefined,
      includesRoot: !props.offersBaseBranch,
    },
    messages,
  );
  const picker = worktreeRepositoryPicker(
    choices,
    selection.selected,
    otherFolders.data?.folders,
    messages,
  );
  const selected = new Set(selection.selected);
  const choose = (paths: ReadonlyArray<string>, remember = true) => {
    setDraftThreadContext(props.draftTarget, { worktreeRepositories: paths });
    if (remember)
      rememberWorktreeRepositories(
        props.project,
        paths.filter((path) => picker.local.has(path)),
      );
  };
  const normalizedFilter = foldSearchText(filter.trim());
  const items = [...choices, ...picker.others];
  const visible =
    normalizedFilter === ""
      ? items
      : items.filter((choice) => matchesFilter(choice, normalizedFilter));
  const filterable = items.length > FILTER_ABOVE_CHOICES;
  // Base UI focuses a Menu.List on click open; keep small menus without a filter as they were.
  const Items = filterable ? MenuPrimitive.List : Fragment;

  const menu = (
    <Menu
      onOpenChange={(next) => {
        setOpen(next);
        if (next) refresh();
        else setFilter("");
      }}
    >
      <MenuTrigger
        render={<ComposerControl size="xs" />}
        className={cn(
          "min-w-0 flex-initial justify-start",
          selection.needsChoice && "text-warning-foreground dark:text-warning-foreground",
        )}
        aria-label={gt`Repositories in the new worktree: ${{ selection: selection.label }}`}
        data-composer-context-control
      >
        <FolderGitIcon className="size-3 shrink-0" aria-hidden />
        <ComposerContextLabel>{selection.label}</ComposerContextLabel>
      </MenuTrigger>
      <MenuPopup align="start" side="top" {...composerFloatingLayerProps}>
        {filterable ? (
          <MenuSearchInput
            autoFocus
            render={<MenuPrimitive.Input />}
            dir={textDirection(filter) ?? "auto"}
            value={filter}
            onChange={(event) => setFilter(event.currentTarget.value)}
            placeholder={gt`Filter repositories`}
            aria-label={gt`Filter repositories`}
          />
        ) : null}
        <Items>
          <MenuGroup>
            <MenuGroupLabel>
              {picker.limitHint ??
                (selection.needsChoice
                  ? gt`Choose the repositories this thread works on`
                  : gt`Each gets its own worktree on the thread's branch`)}
            </MenuGroupLabel>
            {!props.offersBaseBranch && canAdd && normalizedFilter === "" ? (
              <MenuCheckboxItem disabled checked>
                {props.project.title}
              </MenuCheckboxItem>
            ) : null}
            {visible.length === 0 && otherFolders.isPending ? (
              <MenuItem disabled>
                <T>Loading repositories…</T>
              </MenuItem>
            ) : visible.length === 0 ? (
              <MenuItem disabled>
                <T>No repositories match</T>
              </MenuItem>
            ) : null}
            {visible.map((choice, index) => (
              <Fragment key={choice.repositoryPath}>
                {!picker.local.has(choice.repositoryPath) &&
                (index === 0 || picker.local.has(visible[index - 1]!.repositoryPath)) ? (
                  <MenuGroupLabel>
                    <T>Other projects</T>
                  </MenuGroupLabel>
                ) : null}
                <MenuCheckboxItem
                  disabled={picker.disabled(choice.repositoryPath)}
                  checked={selected.has(choice.repositoryPath)}
                  closeOnClick={false}
                  onCheckedChange={() =>
                    choose(
                      picker.toggle(choice.repositoryPath),
                      picker.local.has(choice.repositoryPath),
                    )
                  }
                >
                  <span className="flex min-w-0 items-baseline gap-2">
                    <MenuItemLabel dir={textDirection(choice.name)}>{choice.name}</MenuItemLabel>
                    {choice.relativePath !== undefined && choice.relativePath !== choice.name ? (
                      <MenuItemDetail>{choice.relativePath}</MenuItemDetail>
                    ) : null}
                  </span>
                </MenuCheckboxItem>
              </Fragment>
            ))}
          </MenuGroup>
          {props.offersBaseBranch ? (
            <>
              <MenuSeparator />
              <MenuGroup>
                <MenuGroupLabel>
                  <T>Start from this branch where a repository has it</T>
                </MenuGroupLabel>
                <MenuSearchInput
                  dir="ltr"
                  value={baseBranch}
                  onChange={(event) =>
                    setWorktreeBaseBranch(
                      props.project,
                      trimAsciiWhitespace(event.currentTarget.value),
                    )
                  }
                  placeholder={gt`Each repository's default branch`}
                  aria-label={gt`Base branch`}
                />
              </MenuGroup>
            </>
          ) : null}
          {choices.length > 0 ? (
            <>
              <MenuSeparator />
              <MenuItem
                closeOnClick={false}
                disabled={selected.size === picker.all.length}
                onClick={() => choose(picker.all)}
              >
                <T>Select all</T>
              </MenuItem>
              <MenuItem
                closeOnClick={false}
                disabled={!selection.needsChoice && selected.size === picker.none.length}
                onClick={() => choose(picker.none)}
              >
                <T>Select none</T>
              </MenuItem>
            </>
          ) : null}
        </Items>
      </MenuPopup>
    </Menu>
  );
  return <MenuPrimitive.FilterProvider filter={null}>{menu}</MenuPrimitive.FilterProvider>;
});
