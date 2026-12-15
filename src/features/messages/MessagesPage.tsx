import { useMemo, useState } from "react";
import type { ResponseMeta } from "@/rpp/operations/types";
import { t } from "@/i18n";
import { Link } from "react-router-dom";
import { objectSupport } from "@/application/capability";
import { useConnection } from "@/app/connection-context";
import { useDiscoveryState } from "@/app/discovery-context";
import { useSettings } from "@/app/settings-context";
import {
  ALL_TYPES,
  isKnownType,
  asMessages,
  DEFAULT_MESSAGE_LIMIT,
  MESSAGE_LIMITS,
  MESSAGE_TYPES,
  messageTypeOf,
  otherTypesIn,
  typeLabel,
} from "@/application/messages/messages";
import { createMessageWorkflows } from "@/application/messages/messageWorkflows";
import { createSyntheticQueue, synthesizeMessages } from "@/application/messages/synthesize";
import { acknowledgeAll, bulkRead, createServerQueue, type BulkReadResult, type BulkStop } from "@/application/messages/bulkRead";
import { addRetrieved, cachedId, exportCache, markAcknowledged } from "@/application/messages/messageCache";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "../shared/ConfirmAction";
import { download } from "@/lib/download";
import { MessageTable, type MessageRow } from "./MessageTable";
import { useLocalRun } from "./useLocalRun";
import { useMessageCache } from "./useMessageCache";
import { EmptyState, PageHeader } from "@/components/common/layout";
import { NotConnected } from "@/components/common/NotConnected";
import { Callout } from "@/components/ui/callout";
import { Field, Select } from "@/components/ui/field";
import type { Message } from "@/rpp/core/types/objects";
import { OperationOutcome } from "../shared/OperationOutcome";
import { usePresetSchema } from "../shared/presetSchema";
import { extensionDefinitionOf, messageTypesOf } from "@/rpp/dynamic/objectModel";
import { SubmitButton } from "../shared/SubmitButton";
import { useOperation } from "../shared/useOperation";
import { MessageDetails } from "./MessageDetails";

const header = () => <PageHeader title={t("messages.page.title")} description={t("messages.page.description")} />;

export function MessagesPage() {
  const discovery = useDiscoveryState();
  const { session } = useConnection();
  const { settings } = useSettings();
  const support = objectSupport(discovery, "message");

  if (discovery.status === "not-started" || !session) {
    return (
      <>
        {header()}
        <NotConnected />
      </>
    );
  }
  // Synthesized messages need a connection, but not a server that offers messages.
  if (settings.synthesizeData) {
    return (
      <>
        {header()}
        <Workspace key="synthetic" synthetic />
      </>
    );
  }
  if (discovery.status === "loading") {
    return (
      <>
        {header()}
        <Callout tone="info" title={t("messages.connection.readingCapabilities")} />
      </>
    );
  }
  if (support !== "offered") {
    return (
      <>
        {header()}
        <Callout tone="warning" title={discovery.status === "failed" ? t("messages.connection.capabilitiesFailed") : t("messages.connection.notOffered")}>
          {discovery.status === "failed" ? discovery.error.message : t("messages.connection.discoveryNotListed")}
        </Callout>
      </>
    );
  }
  return (
    <>
      {header()}
      <Workspace key="live" synthetic={false} />
    </>
  );
}


type BulkVariables = { types: readonly string[]; count: number; acknowledge: "auto" | "acknowledge"; carryOver?: readonly Message[] };

const now = () => new Date().toISOString();

/** A run against the server has at least one response; only a made-up queue has none. */
function withMeta<T extends { meta: ResponseMeta | undefined }>(result: T): { data: T; meta: ResponseMeta } {
  if (!result.meta) throw new Error(t("messages.error.noResponse"));
  return { data: result, meta: result.meta };
}

function stopText(stop: BulkStop): string {
  switch (stop.reason) {
    case "count": return t("messages.bulk.stop.count");
    case "empty": return t("messages.bulk.stop.empty");
    case "repeated": return t("messages.bulk.stop.repeated", { id: stop.id });
    case "needs-confirmation": return t("messages.bulk.stop.needsConfirmation");
  }
}

const bulkSummary = (result: BulkReadResult) => `${t("messages.bulk.outcome", { read: result.read, acknowledged: result.acknowledged })} ${stopText(result.stop)}`;

function Workspace({ synthetic }: { synthetic: boolean }) {
  const { session } = useConnection();
  const { settings } = useSettings();
  const workflows = useMemo(() => (session ? createMessageWorkflows(session.client) : undefined), [session]);
  const queue = useMemo(() => (synthetic ? createSyntheticQueue() : session ? createServerQueue(session.client, session.exchanges) : undefined), [synthetic, session]);
  const { cache, update } = useMessageCache();

  const [messages, setMessages] = useState<Message[]>([]);
  // What the list shows: the result of First message, or the messages a bulk read kept.
  const [view, setView] = useState<"none" | "first" | "bulk">(() => (cache.length > 0 ? "bulk" : "none"));
  const [type, setType] = useState(ALL_TYPES);
  const [applied, setApplied] = useState(ALL_TYPES);
  const [limit, setLimit] = useState<number>(() => ((MESSAGE_LIMITS as readonly number[]).includes(settings.messageLimit) ? settings.messageLimit : DEFAULT_MESSAGE_LIMIT));
  const [selected, setSelected] = useState<string>();
  const [removed, setRemoved] = useState<string>();
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [progress, setProgress] = useState({ read: 0, acknowledged: 0 });
  const [dismissed, setDismissed] = useState<BulkReadResult>();

  const take = (list: Message[], forType: string) => {
    setMessages(list);
    setView("first");
    setApplied(forType);
    setSelected(undefined);
    setRemoved(undefined);
  };

  const retrieve = useOperation(
    (variables: { type: string }, signal) => {
      if (!workflows) throw new Error(t("messages.error.retrieveNeedsConnection"));
      return workflows.retrieve(variables.type === ALL_TYPES ? [] : [variables.type], { signal });
    },
    (result, variables) => take(asMessages(result.data), variables.type),
  );
  const acknowledge = useOperation(
    (id: string, signal) => {
      if (!workflows) throw new Error(t("messages.error.acknowledgeNeedsConnection"));
      return workflows.acknowledge(id, { signal });
    },
    (result, id) => {
      if (view === "bulk") {
        const record = session?.exchanges.entries().find((entry) => entry.id === result.meta.exchangeId);
        update((current) => markAcknowledged(current, id, record, now()));
      } else {
        setMessages((current) => current.filter((message) => message.id !== id));
        setSelected(undefined);
      }
    },
  );

  // Every message and acknowledgement goes into the cache as it happens, so a failure or a stop keeps what was done.
  const runBulk = (variables: BulkVariables, signal: AbortSignal) => {
    if (!queue) throw new Error(t("messages.error.retrieveNeedsConnection"));
    setProgress({ read: variables.carryOver?.length ?? 0, acknowledged: 0 });
    return bulkRead(queue, {
      ...variables,
      signal,
      onRetrieved: (list, exchange) => {
        update((current) => addRetrieved(current, list, exchange, now()));
        setProgress((current) => ({ ...current, read: current.read + list.length }));
      },
      onAcknowledged: (id, exchange) => {
        update((current) => markAcknowledged(current, id, exchange, now()));
        setProgress((current) => ({ ...current, acknowledged: current.acknowledged + 1 }));
      },
    });
  };
  const runDelete = (ids: readonly string[], signal: AbortSignal) => {
    if (!queue) throw new Error(t("messages.error.acknowledgeNeedsConnection"));
    return acknowledgeAll(queue, ids, {
      signal,
      onAcknowledged: (id, exchange) => {
        update((current) => markAcknowledged(current, id, exchange, now()));
        setChecked((current) => new Set([...current].filter((entry) => entry !== id)));
      },
    });
  };
  const liveBulk = useOperation(async (variables: BulkVariables, signal) => withMeta(await runBulk(variables, signal)), undefined, { keep: "messages:bulk" });
  const localBulk = useLocalRun(runBulk);
  const liveDelete = useOperation(async (ids: readonly string[], signal) => withMeta(await runDelete(ids, signal)), undefined, { keep: "messages:delete" });
  const localDelete = useLocalRun(runDelete);

  const bulk = synthetic
    ? { pending: localBulk.pending, result: localBulk.result, start: localBulk.start, cancel: localBulk.cancel }
    : { pending: liveBulk.pending, result: liveBulk.result?.data, start: liveBulk.start, cancel: liveBulk.cancel };
  const deleting = synthetic ? localDelete.pending : liveDelete.pending;
  const deleteSelected = (ids: readonly string[]) => (synthetic ? localDelete.start(ids) : liveDelete.start(ids));
  const busy = bulk.pending || deleting || retrieve.pending;

  const show = () => {
    if (synthetic) take(synthesizeMessages({ types: type === ALL_TYPES ? [] : [type] }), type);
    else retrieve.start({ type });
  };
  const startBulk = (variables: Omit<BulkVariables, "types" | "count">) => {
    setView("bulk");
    setSelected(undefined);
    setRemoved(undefined);
    bulk.start({ types: type === ALL_TYPES ? [] : [type], count: limit, ...variables });
  };
  const acknowledgeMessage = (id: string) => {
    if (!synthetic) return acknowledge.start(id);
    if (view === "bulk") {
      void queue?.acknowledge(id, new AbortController().signal).then(() => update((current) => markAcknowledged(current, id, undefined, now())));
      return;
    }
    setMessages((current) => current.filter((message) => message.id !== id));
    setSelected(undefined);
    setRemoved(id);
  };

  // Besides the draft's types, those the server's schema allows (such as an extension's) and those it sent.
  const { query: schema } = usePresetSchema();
  const document = schema.data?.document;
  const kept = cache.map((entry) => entry.message);
  const others = [...new Set([...(document === undefined ? [] : messageTypesOf(document)), ...otherTypesIn(messages), ...otherTypesIn(kept)])].filter((id) => !isKnownType(id));
  const options = [...MESSAGE_TYPES.map((entry) => entry.id), ...others];
  // Types the client has no view for but the server's schema defines are not unknown: the details show them by it.
  const described = new Set(document === undefined ? [] : messageTypesOf(document));
  const firstRows: MessageRow[] = messages.slice(0, limit).map((message) => ({ message }));
  const bulkRows: MessageRow[] = cache.map((entry) => ({ message: entry.message, acknowledgedAt: entry.acknowledgedAt }));
  const rows = view === "bulk" ? bulkRows : firstRows;
  const chosenEntry = view === "bulk" ? cache.find((entry) => cachedId(entry) === selected) : undefined;
  const chosen = view === "bulk" ? chosenEntry?.message : messages.find((message) => message.id === selected);
  const strays = view !== "first" || applied === ALL_TYPES ? 0 : messages.filter((message) => messageTypeOf(message) !== applied).length;
  const onServer = cache.filter((entry) => entry.acknowledgedAt === undefined).map(cachedId);
  const toDelete = onServer.filter((id) => checked.has(id));
  const acknowledgedCount = cache.length - onServer.length;

  const ask = bulk.result?.stop.reason === "needs-confirmation" && bulk.result !== dismissed ? { result: bulk.result, stop: bulk.result.stop } : undefined;
  const firstPending = ask?.stop.pending[0];

  return (
    <div className="flex flex-col gap-6">
      {synthetic && (
        <Callout tone="warning" title={t("messages.synthetic.title")}>
          {t("messages.synthetic.descriptionBeforeSettings")} <Link to="/developer/settings" className="underline">{t("messages.synthetic.settings")}</Link>{t("messages.synthetic.descriptionAfterSettings")}
        </Callout>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          show();
        }}
        className="flex flex-wrap items-end gap-x-4 gap-y-3"
      >
        <Field label={t("messages.filter.type")} className="w-64">
          {(control) => (
            <Select {...control} value={type} onChange={(event) => setType(event.target.value)}>
              <option value={ALL_TYPES}>{t("messages.filter.allTypes")}</option>
              {options.map((id) => (
                // An option cannot hold a mark; its tooltip names the extension's definition.
                <option key={id} value={id} title={extensionDefinitionOf(document, id) && t("dynamic.form.originDefined", { definition: extensionDefinitionOf(document, id) ?? "" })}>
                  {typeLabel(id)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t("messages.filter.showAtMost")} className="w-40">
          {(control) => (
            <Select {...control} value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
              {MESSAGE_LIMITS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <SubmitButton pending={retrieve.pending} disabled={busy}>{t("messages.action.show")}</SubmitButton>
        <Button variant="secondary" disabled={busy} aria-busy={bulk.pending} onClick={() => startBulk({ acknowledge: "auto" })}>
          {t("messages.action.bulkRead")}
        </Button>
        {bulk.pending && (
          <Button variant="ghost" onClick={bulk.cancel}>
            {t("messages.bulk.stopRun")}
          </Button>
        )}
      </form>
      {!synthetic && <p className="max-w-[62ch] text-sm text-muted-foreground">{t("messages.queue.behavior")}</p>}
      <p className="max-w-[62ch] text-sm text-muted-foreground">{t("messages.bulk.behavior")}</p>

      {bulk.pending && (
        <p role="status" className="text-sm">
          {t("messages.bulk.progress", { read: progress.read, count: limit, acknowledged: progress.acknowledged })}
        </p>
      )}

      {ask && (
        <ConfirmAction
          startOpen
          destructive
          trigger={t("messages.action.bulkRead")}
          title={t("messages.bulk.confirm.title")}
          confirmLabel={t("messages.bulk.confirm.action", { count: limit })}
          onCancel={() => setDismissed(ask.result)}
          onConfirm={() => {
            setDismissed(ask.result);
            startBulk({ acknowledge: "acknowledge", carryOver: ask.stop.pending });
          }}
        >
          <div className="flex flex-col gap-2">
            <p>
              {ask.stop.mode === "queued"
                ? t("messages.bulk.confirm.queued", { id: String(firstPending?.id ?? "") })
                : t("messages.bulk.confirm.undetermined", { id: String(firstPending?.id ?? ""), status: String(firstPending?.status ?? t("messages.value.notGiven")) })}
            </p>
            <p>{t("messages.bulk.confirm.consequence", { count: limit })}</p>
            {type !== ALL_TYPES && <p>{t("messages.bulk.confirm.typeIgnored", { type: typeLabel(type) })}</p>}
          </div>
        </ConfirmAction>
      )}

      <OperationOutcome among={[retrieve, acknowledge, liveBulk, liveDelete]} operation={retrieve} success={t("messages.outcome.retrieved", { count: retrieve.result?.data.length ?? 0 })} />
      <OperationOutcome among={[retrieve, acknowledge, liveBulk, liveDelete]} operation={acknowledge} success={t("messages.outcome.acknowledged", { id: acknowledge.variables ?? t("messages.noun.message") })} />
      <OperationOutcome among={[retrieve, acknowledge, liveBulk, liveDelete]} operation={liveBulk} success={liveBulk.result ? bulkSummary(liveBulk.result.data) : ""} />
      <OperationOutcome among={[retrieve, acknowledge, liveBulk, liveDelete]} operation={liveDelete} success={t("messages.bulk.deleted", { count: liveDelete.result?.data.acknowledged ?? 0 })} />
      {synthetic && localBulk.result && <Callout tone="success" title={bulkSummary(localBulk.result)} />}
      {removed && (
        <Callout tone="success" title={t("messages.synthetic.removed", { id: removed })}>
          {t("messages.synthetic.removedDescription")}
        </Callout>
      )}
      {strays > 0 && (
        <Callout tone="warning" title={t("messages.warning.otherTypes")}>
          {t("messages.warning.otherTypesDescription", { count: strays, type: typeLabel(applied) })}
        </Callout>
      )}

      {view === "none" ? (
        <Callout tone="info" title={t("messages.empty.notRetrieved.title")}>
          {t("messages.empty.notRetrieved.description")}
        </Callout>
      ) : rows.length === 0 ? (
        <EmptyState title={t("messages.empty.none.title")}>{view === "bulk" || applied === ALL_TYPES ? t("messages.empty.none.all") : t("messages.empty.none.filtered", { type: typeLabel(applied) })}</EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          {view === "bulk" ? (
            <>
              <p role="status" className="text-sm text-muted-foreground">
                {t("messages.bulk.kept", { total: cache.length, acknowledged: acknowledgedCount })}
              </p>
              <p className="max-w-[62ch] text-sm text-muted-foreground">{t("messages.bulk.memoryOnly")}</p>
              <div className="flex flex-wrap items-start gap-2">
                <ConfirmAction
                  key={toDelete.join(" ")}
                  destructive
                  disabled={toDelete.length === 0 || busy}
                  pending={deleting}
                  trigger={t("messages.bulk.deleteSelected", { count: toDelete.length })}
                  title={t("messages.bulk.deleteTitle", { count: toDelete.length })}
                  confirmLabel={t("messages.bulk.deleteConfirm", { count: toDelete.length })}
                  onConfirm={() => deleteSelected(toDelete)}
                >
                  <p>{synthetic ? t("messages.bulk.deleteSyntheticDescription") : t("messages.bulk.deleteDescription")}</p>
                  <ul className="mt-2 list-disc pl-5">
                    {toDelete.map((id) => (
                      <li key={id}>
                        <code>{id}</code>
                      </li>
                    ))}
                  </ul>
                </ConfirmAction>
                <Button variant="secondary" onClick={() => download(`rpp-messages-${now().replace(/[:.]/g, "-")}.json`, exportCache(cache, now()), "application/json")}>
                  {t("messages.bulk.download")}
                </Button>
                <ConfirmAction
                  disabled={busy}
                  trigger={t("messages.bulk.clear")}
                  title={t("messages.bulk.clearTitle")}
                  confirmLabel={t("messages.bulk.clear")}
                  onConfirm={() => {
                    update(() => []);
                    setChecked(new Set());
                    setSelected(undefined);
                    setView("none");
                  }}
                >
                  {t("messages.bulk.clearDescription", { count: acknowledgedCount })}
                </ConfirmAction>
              </div>
            </>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              {messages.length > firstRows.length ? t("messages.list.showingMore", { shown: firstRows.length, total: messages.length }) : t("messages.list.showing", { shown: firstRows.length, total: messages.length })}
            </p>
          )}
          <MessageTable
            rows={rows}
            selected={selected}
            onSelect={setSelected}
            selection={view === "bulk" ? { checked, onChange: setChecked } : undefined}
            document={document}
            described={described}
          />
        </div>
      )}

      {chosen && <MessageDetails key={selected} message={chosen} cached={chosenEntry} pending={acknowledge.pending} onAcknowledge={acknowledgeMessage} />}
    </div>
  );
}
