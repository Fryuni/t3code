import { worktreeRepositoryPicker } from "@t3tools/client-runtime/state/thread-repositories";
import { useAtomValue } from "@effect/atom-react";
import { msg } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import { type NewChatDraft, newChatDraftAtom, updateNewChat } from "../../state/newChat.ts";
import { Button } from "../../ui/Button.tsx";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import { Icon } from "../../ui/Icon.tsx";
import { NavigationBar } from "../../ui/NavigationBar.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ListMessage } from "../forge/ForgeUI.tsx";
import { useNewChatContext } from "./newChatContext.ts";

function RepositoriesChecklist(props: { readonly draft: NewChatDraft }) {
  const theme = useTheme();
  const m = useMessages();
  const {
    repositoryChoices: local,
    repositorySelection: selection,
    otherFolders,
  } = useNewChatContext(props.draft, true);
  const picker = worktreeRepositoryPicker(local ?? [], selection.selected, otherFolders ?? [], m);
  const loading = local === null || (local.length === 0 && otherFolders === null);
  const selected = new Set(selection.selected);
  const toggle = (path: string) => {
    updateNewChat({
      repositories: picker.toggle(path),
    });
  };
  return (
    <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
      <NavigationBar title={{ text: m(msg("Repositories")) }} />
      {loading || (local.length === 0 && picker.others.length === 0) ? (
        <ListMessage
          icon="folder"
          title={
            loading
              ? m(msg("Loading repositories…"))
              : m(msg("This project tracks no repositories"))
          }
        />
      ) : (
        <ScrollPage gap={16} paddingTop={16} paddingBottom={24} paddingHorizontal={16}>
          <Text key="hint" fontSize={13} color={theme.secondary} numberOfLines={0}>
            {picker.limitHint ??
              (selection.needsChoice
                ? m(msg("Choose the repositories this thread works on."))
                : m(msg("Each gets its own worktree on the thread's branch.")))}
          </Text>
          {picker.local.size > 0 ? (
            <View key="bulk" layout={{ flexDirection: "row", gap: 8 }}>
              <Button
                label={m(msg("Select all"))}
                compact
                disabled={selected.size === picker.all.length}
                onPress={() => updateNewChat({ repositories: picker.all })}
              />
              <Button
                label={m(msg("Select none"))}
                compact
                disabled={!selection.needsChoice && selected.size === picker.none.length}
                onPress={() => updateNewChat({ repositories: picker.none })}
              />
            </View>
          ) : null}
          {[local, picker.others].map((group, index) =>
            group.length === 0 ? null : (
              <GroupedSection
                key={index === 0 ? "local" : "others"}
                {...(index === 1 ? { title: m(msg("Other projects")) } : {})}
              >
                {group.map((choice) => (
                  <GroupedRow
                    key={choice.repositoryPath}
                    icon="folder"
                    title={choice.name}
                    disabled={picker.disabled(choice.repositoryPath)}
                    {...(choice.relativePath !== undefined && choice.relativePath !== choice.name
                      ? { subtitle: choice.relativePath }
                      : {})}
                    accessory={
                      <Icon
                        name={
                          selected.has(choice.repositoryPath) ? "checkmark.circle.fill" : "circle"
                        }
                        size={22}
                        color={selected.has(choice.repositoryPath) ? theme.icon : theme.iconMuted}
                      />
                    }
                    onPress={() => toggle(choice.repositoryPath)}
                  />
                ))}
              </GroupedSection>
            ),
          )}
        </ScrollPage>
      )}
    </View>
  );
}

/** apps/mobile's NewTaskRepositories checklist: the tracked repositories a new worktree takes. */
export function NewChatRepositoriesScreen() {
  const draft = useAtomValue(newChatDraftAtom);
  return draft === null ? null : <RepositoriesChecklist draft={draft} />;
}
