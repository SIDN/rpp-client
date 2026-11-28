import type { ReactNode } from "react";
import { t } from "@/i18n";
import { objectSupport } from "@/application/capability";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import { NotConnected } from "@/components/common/NotConnected";
import { Callout } from "@/components/ui/callout";
import type { ResourceType } from "@/rpp/core/types/resources";

/**
 * The header, then the screen only once there is a connection to a server that lists `type`; otherwise why not. With
 * `synthetic` the screen makes up its data, so it only needs the connection, not the server's support for `type`.
 */
export function ScreenGate({ header, type, notOffered, notListed, synthetic = false, children }: { header: ReactNode; type: ResourceType; notOffered: string; notListed: string; synthetic?: boolean; children: () => ReactNode }) {
  const discovery = useDiscoveryState();
  const { session } = useConnection();
  const support = objectSupport(discovery, type);

  let body: ReactNode;
  if (discovery.status === "not-started" || !session) {
    body = <NotConnected />;
  } else if (synthetic) {
    body = children();
  } else if (discovery.status === "loading") {
    body = <Callout tone="info" title={t("organisations.connection.readingCapabilities")} />;
  } else if (support !== "offered") {
    body = (
      <Callout tone="warning" title={discovery.status === "failed" ? t("organisations.connection.capabilitiesFailed") : notOffered}>
        {discovery.status === "failed" ? discovery.error.message : notListed}
      </Callout>
    );
  } else {
    body = children();
  }
  return (
    <>
      {header}
      {body}
    </>
  );
}
