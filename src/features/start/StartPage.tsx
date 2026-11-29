import { useSearchParams } from "react-router-dom";
import { Section } from "@/components/common/layout";
import { Field, Select } from "@/components/ui/field";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { DEFAULT_LIFECYCLE_SUBJECT, isLifecycleSubject, LIFECYCLES, lifecycleOf, type LifecycleActor, type LifecycleSubject } from "@/rpp/core/status/lifecycles";
import { describeStatus } from "@/rpp/core/status/statuses";
import { LifecycleDiagram } from "./LifecycleDiagram";

const SUBJECT: Record<LifecycleSubject, string> = {
  domainName: "start.subject.domainName",
  contact: "start.subject.contact",
  host: "start.subject.host",
  organisation: "start.subject.organisation",
  organisationRole: "start.subject.organisationRole",
  user: "start.subject.user",
};

function LegendLine({ actor }: { actor: LifecycleActor }) {
  const dash = actor === "server" ? "6 5" : actor === "either" ? "1.5 4.5" : undefined;
  return (
    <li className="flex items-center gap-2">
      <svg aria-hidden viewBox="0 0 40 10" className="h-2.5 w-10">
        <line x1={2} y1={5} x2={38} y2={5} strokeDasharray={dash} strokeLinecap="round" className={cn("stroke-2", actor === "server" ? "stroke-muted-foreground" : "stroke-primary")} />
      </svg>
      {t(`start.legend.${actor}`)}
    </li>
  );
}

function Legend() {
  return (
    <ul aria-label={t("start.legend.label")} className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
      <LegendLine actor="client" />
      <LegendLine actor="server" />
      <LegendLine actor="either" />
      <li className="flex items-center gap-2">
        <span aria-hidden className="h-3.5 w-6 rounded-sm border-[1.5px] border-warning bg-warning-soft" />
        {t("start.legend.pending")}
      </li>
    </ul>
  );
}

/** The start screen: an introduction to RPP and this client, then how each object of the data objects draft moves between statuses. Needs no server. */
export function StartPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("object");
  const subject = isLifecycleSubject(requested) ? requested : DEFAULT_LIFECYCLE_SUBJECT;
  const lifecycle = lifecycleOf(subject);
  const [main, ...more] = lifecycle.diagrams;

  const choose = (value: string) => {
    setParams(value === DEFAULT_LIFECYCLE_SUBJECT ? {} : { object: value }, { replace: true });
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="border-b border-border pb-5">
        <h1>{t("start.title")}</h1>
        <div className="mt-3 flex flex-col gap-3 text-muted-foreground">
          <p className="text-pretty">{t("start.description")}</p>
          <p className="text-pretty">{t("start.client")}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <p className="max-w-[68ch] text-pretty">{t("start.intro")}</p>
        <Field label={t("start.subject.label")} className="w-60">
          {(control) => (
            <Select {...control} value={subject} onChange={(event) => choose(event.target.value)}>
              {LIFECYCLES.map((entry) => (
                <option key={entry.subject} value={entry.subject}>
                  {t(SUBJECT[entry.subject])}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Legend />
      {main && <LifecycleDiagram key={main.id} diagram={main} titleKey={`start.diagram.${main.id}`} continuedIn={more[0]?.figure} />}
      {more.map((diagram) => (
        <LifecycleDiagram key={diagram.id} diagram={diagram} titleKey={`start.diagram.${diagram.id}`} />
      ))}
      {lifecycle.flags.length > 0 && (
        <Section id="start-flags" title={t("start.flags.title")} description={`${t("start.flags.description")}${lifecycle.flags.includes("linked") ? ` ${t("start.flags.linked")}` : ""}`}>
          <ul className="flex flex-wrap gap-2">
            {lifecycle.flags.map((flag) => {
              const { setBy } = describeStatus(lifecycle.statusType, flag);
              return (
                <li key={flag} className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1 text-sm">
                  <code>{flag}</code>
                  <span className="text-xs text-muted-foreground">{t(`start.setBy.${setBy}`)}</span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </div>
  );
}
