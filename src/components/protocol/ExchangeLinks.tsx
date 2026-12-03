import { Link } from "react-router-dom";
import { t } from "@/i18n";
import { exchangeHref } from "./exchangeHref";

/** Links to the recorded exchanges of an action on the Exchanges screen; nothing when there are none. */
export function ExchangeLinks({ ids }: { ids: readonly string[] }) {
  if (ids.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      {t(ids.length === 1 ? "protocol.exchange.label" : "protocol.exchange.labelMany")}
      {ids.map((id) => (
        <Link
          key={id}
          to={exchangeHref(id)}
          aria-label={t("protocol.exchange.open", { id })}
          className="font-mono underline underline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          {id}
        </Link>
      ))}
    </span>
  );
}
