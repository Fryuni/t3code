import {
  addLinkedMachinesLabel,
  type LinkedConnectionResult,
  linkedConnectionSummary,
} from "@t3tools/client-runtime/link-batch";
import { offersLinkedEnvironments } from "@t3tools/client-runtime/link-request";
import { linkedEnvironmentsToConnect } from "@t3tools/client-runtime/state/peerLinks";
import * as DateTime from "effect/DateTime";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useAppForeground, useIsFocused } from "../../lib/screenState.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import {
  peerLinkEnvironment,
  usePeerLinks,
  useLinkedEnvironmentConnector,
} from "../../state/peerLinks.ts";
import { useNowMinuteMs } from "../usage/UsageLimits.tsx";
import { useAtomValue } from "@effect/atom-react";
import {
  AuthAccessReadScope,
  AuthEnvironmentMaintainScope,
  sessionGrantsScope,
} from "@t3tools/contracts/auth";
import { sessionPermissionsUnavailableMessage } from "@t3tools/shared/authScopeOptions";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { msg } from "gt-i18n";
import { useEffect, useState } from "react";
import { useNavigation, useRoute } from "nitro-ui-navigation";
import type { StackNavigationProp } from "nitro-ui-navigation";
import { View } from "nitro-ui-renderer";

import { useMessages } from "../../i18n/messages.ts";
import type { SettingsRoutes } from "../../routes.ts";
import { environmentPresentations } from "../../state/environments.ts";
import { sessionHasScope, environmentSession } from "../../state/server.ts";
import { GroupedRow, GroupedSection } from "../../ui/Grouped.tsx";
import { useTheme } from "../../ui/theme.ts";
import { ActionRow, Note, SettingsPage, ToggleRow } from "./controls.tsx";
import { selectOnlySettingsEnvironment } from "./EnvironmentPicker.tsx";
import { ProvidersSection, RoutesSection, ServerUpdateSection } from "./EnvironmentSections.tsx";
import { SharedThreadsSection } from "./SharedThreadsSection.tsx";
import { ConnectionEnvironmentRow, setEnvironmentPinned } from "./EnvironmentRows.tsx";

/** apps/mobile's environment detail page: connection, routes, T3 Code updates and providers. */
export function EnvironmentScreen() {
  const theme = useTheme();
  const m = useMessages();
  const navigation = useNavigation<StackNavigationProp<SettingsRoutes>>();
  const { environmentId } = useRoute().params as SettingsRoutes["Environment"];
  const presentation = useAtomValue(environmentPresentations.presentationAtom(environmentId));
  const sessionResult = useAtomValue(environmentSession.sessionStateAtom(environmentId));
  const [expanded, setExpanded] = useState(false);

  if (presentation === null) {
    return (
      <View layout={{ flex: 1 }} style={{ background: theme.screen }}>
        <SettingsPage>
          <Note>{m(msg("This environment is no longer saved on this device."))}</Note>
        </SettingsPage>
      </View>
    );
  }
  const entry = presentation.entry;
  const connected = entry.enabled && presentation.connection.phase === "connected";
  const outdated = entry.serverUpdateRequired === true;
  const failed = AsyncResult.isFailure(sessionResult);
  const session = AsyncResult.getOrElse(sessionResult, () => null);
  const allowed =
    !failed &&
    connected &&
    session?.authenticated === true &&
    sessionGrantsScope(session, AuthEnvironmentMaintainScope);
  const permissionNotice = outdated
    ? null
    : !connected
      ? m(msg("Connect this environment to manage it."))
      : allowed
        ? null
        : failed || session === null || !session.authenticated
          ? sessionPermissionsUnavailableMessage(
              {
                connected,
                failed,
                rejected: !failed && session?.authenticated === false,
              },
              m,
            )
          : m(msg("This connection does not have permission to manage the environment."));

  return (
    <SettingsPage>
      <GroupedSection title={m(msg("Connection"))}>
        <ConnectionEnvironmentRow
          presentation={presentation}
          expanded={expanded}
          onToggle={() => setExpanded((value) => !value)}
          onRemoved={() => navigation.goBack()}
        />
        <ToggleRow
          title={m(msg({ context: "verb, keep the environment at the top" })`Pin`)}
          description={m(msg("Pinned environments come first in environment pickers."))}
          value={entry.pinned === true}
          onChange={(pinned) => setEnvironmentPinned(environmentId, pinned)}
        />
      </GroupedSection>
      <RoutesSection environmentId={environmentId} />
      {connected &&
      !outdated &&
      offersLinkedEnvironments(presentation.serverConfig) &&
      sessionHasScope(sessionResult, AuthAccessReadScope) ? (
        <AddLinkedMachines environmentId={environmentId} />
      ) : null}
      <GroupedSection>
        <GroupedRow
          icon="person.2"
          title={m(msg("Sharing & access"))}
          subtitle={m(msg("Clients and pairing links"))}
          chevron
          onPress={() => {
            selectOnlySettingsEnvironment(environmentId);
            navigation.push("Access");
          }}
        />
      </GroupedSection>
      {connected ? <SharedThreadsSection environmentId={environmentId} /> : null}
      {outdated ? (
        <ServerUpdateSection environmentId={environmentId} connected={connected} outdated />
      ) : null}
      {permissionNotice === null ? null : <Note>{permissionNotice}</Note>}
      {presentation.serverConfig !== null && !outdated ? (
        <ServerUpdateSection environmentId={environmentId} connected={connected} outdated={false} />
      ) : null}
      {presentation.serverConfig !== null && !outdated ? (
        <ProvidersSection environmentId={environmentId} />
      ) : null}
    </SettingsPage>
  );
}

function AddLinkedMachines({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const m = useMessages();
  const { mayPair, connect } = useLinkedEnvironmentConnector(environmentId);
  const links = usePeerLinks(environmentId, mayPair);
  const focused = useIsFocused();
  const foreground = useAppForeground();
  // Link changes on other devices are not pushed to this screen.
  useEffect(() => {
    if (!mayPair || !focused || !foreground) return;
    const list = peerLinkEnvironment.list({ environmentId, input: {} });
    if (!appAtomRegistry.get(list).waiting) appAtomRegistry.refresh(list);
  }, [environmentId, mayPair, focused, foreground]);
  const saved = useAtomValue(environmentPresentations.presentationsAtom);
  const now = useNowMinuteMs();
  const [result, setResult] = useState<LinkedConnectionResult | "connecting" | null>(null);
  const connecting = result === "connecting";
  if (!mayPair || !AsyncResult.isSuccess(links)) return null;
  const targets = linkedEnvironmentsToConnect(links.value.links, saved, DateTime.makeUnsafe(now));
  if (targets.length === 0 && !result) return null;
  const add = async () => {
    setResult("connecting");
    setResult(await peerLinkEnvironment.connectBatch(appAtomRegistry, targets, connect));
  };
  return (
    <>
      {targets.length > 0 || connecting ? (
        <GroupedSection>
          <ActionRow
            icon="plus"
            title={addLinkedMachinesLabel(targets.length, m)}
            busy={connecting}
            busyTitle={m(msg("Connecting…"))}
            onPress={add}
          />
        </GroupedSection>
      ) : null}
      {result && !connecting ? <Note>{linkedConnectionSummary(result, m)}</Note> : null}
    </>
  );
}
