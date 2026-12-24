import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PeerLinkSummary } from "@t3tools/contracts/peerLink";
import * as Atom from "effect/reactivity/Atom";
import { RegistryContext, useAtom } from "@effect/atom-react";
import {
  addLinkedMachinesLabel,
  linkedConnectionSummary,
} from "@t3tools/client-runtime/link-batch";
import { linkedEnvironmentsToConnect } from "@t3tools/client-runtime/state/peerLinks";
import * as DateTime from "effect/DateTime";
import { useGT, useMessages } from "gt-react";
import { PlusIcon } from "lucide-react";
import { useContext } from "react";

import { useNowMinute } from "~/hooks/useNowMinute";

import { useEnvironments } from "~/state/environments";
import { useLinkedEnvironmentConnector } from "~/state/linkedThreadView";
import { peerLinkEnvironment } from "~/state/peerLinks";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";

// Map and list can switch while the same batch is running.
const connectingAtom = Atom.family((id: EnvironmentId) =>
  Atom.make(false).pipe(
    Atom.setIdleTTL(60_000),
    Atom.withLabel(`connecting-linked-machines:${id}`),
  ),
);

export function ConnectLinkedMachinesButton({
  viaEnvironmentId,
  links,
}: {
  readonly viaEnvironmentId: EnvironmentId;
  readonly links: ReadonlyArray<PeerLinkSummary>;
}) {
  const registry = useContext(RegistryContext);
  const gt = useGT();
  const m = useMessages();
  const { presentationById } = useEnvironments();
  const { mayPair, connect } = useLinkedEnvironmentConnector(viaEnvironmentId);
  const [connecting, setConnecting] = useAtom(connectingAtom(viaEnvironmentId));
  const targets = linkedEnvironmentsToConnect(
    links,
    presentationById,
    DateTime.makeUnsafe(useNowMinute()),
  );
  if (!mayPair || (targets.length === 0 && !connecting)) return null;

  const add = async () => {
    setConnecting(true);
    const result = await peerLinkEnvironment.connectBatch(registry, targets, connect);
    setConnecting(false);
    toastManager.add({
      type:
        result.total === 0
          ? "info"
          : result.connected === result.total
            ? "success"
            : result.connected
              ? "warning"
              : "error",
      title: linkedConnectionSummary(result, m),
    });
  };
  return (
    <Button size="xs" variant="outline" disabled={connecting} onClick={add}>
      <PlusIcon className="size-3" />
      {connecting ? gt`Connecting…` : addLinkedMachinesLabel(targets.length, m)}
    </Button>
  );
}
