import { useId, useMemo, useState } from "react";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import type { LifecycleActor, LifecycleDiagram as Diagram, LifecycleState } from "@/rpp/core/status/lifecycles";
import { actorsOf, LINE_HEIGHT, placeDiagram, stateLines, type Box, type LineJoiner, type PlacedTransition } from "./lifecycleLayout";

const SPEC = "https://ietf-wg-rpp.github.io/draft-ietf-rpp-data-objects/draft-ietf-rpp-data-objects.html";

const JOINER: Record<LineJoiner, string> = {
  with: "start.joiner.all",
  all: "start.joiner.all",
  oneOf: "start.joiner.oneOf",
  anyOf: "start.joiner.anyOf",
};

const ACTOR: Record<LifecycleActor, string> = {
  client: "start.actor.client",
  server: "start.actor.server",
  either: "start.actor.either",
};

/** A client's request draws a solid line, the server's own move a dashed one, and either of them a dotted one. */
const LINE: Record<LifecycleActor, { className: string; dash?: string }> = {
  client: { className: "stroke-primary" },
  server: { className: "stroke-muted-foreground", dash: "6 5" },
  either: { className: "stroke-primary", dash: "1.5 4.5" },
};

const ARROW_FILL: Record<LifecycleActor, string> = {
  client: "fill-primary",
  server: "fill-muted-foreground",
  either: "fill-primary",
};

const BOX: Record<LifecycleState["kind"], string> = {
  pending: "fill-warning-soft stroke-warning",
  operational: "fill-surface stroke-primary",
  end: "fill-muted stroke-border",
  continued: "fill-surface stroke-muted-foreground",
  group: "fill-muted/40 stroke-border",
};

function StepBadge({ x, y, step, strong }: { x: number; y: number; step: number; strong: boolean }) {
  return (
    <g aria-hidden>
      <circle cx={x} cy={y} r={10} className={cn("stroke-2 transition-colors motion-reduce:transition-none", strong ? "fill-primary stroke-primary" : "fill-surface stroke-border")} />
      <text x={x} y={y} dy="0.35em" textAnchor="middle" className={cn("text-[11px] font-semibold tabular-nums", strong ? "fill-primary-foreground" : "fill-foreground")}>
        {step}
      </text>
    </g>
  );
}

function StateBox({ state, box, lit, dim, figure }: { state: LifecycleState; box: Box; lit: boolean; dim: boolean; figure: number | undefined }) {
  const group = state.kind === "group";
  const lines = stateLines(state);
  const top = box.y + 11 + LINE_HEIGHT / 2;
  return (
    <g className={cn("transition-opacity motion-reduce:transition-none", dim && "opacity-30")}>
      <rect
        x={box.x}
        y={box.y}
        width={box.width}
        height={box.height}
        rx={group ? 14 : 8}
        strokeDasharray={group || state.kind === "continued" ? "5 4" : undefined}
        className={cn(BOX[state.kind], lit ? "stroke-[3]" : "stroke-[1.5]")}
      />
      {group ? (
        <text x={box.x + 20} y={box.y + 28} className="fill-muted-foreground text-xs">
          {t("start.state.group")}
        </text>
      ) : lines.length === 0 ? (
        <text x={box.x + box.width / 2} y={top} dy="0.35em" textAnchor="middle" className="fill-foreground text-[13px] font-medium">
          {t("start.state.purged")}
        </text>
      ) : (
        lines.map((line, index) => (
          <text key={line.status} x={box.x + box.width / 2} y={top + index * LINE_HEIGHT} dy="0.35em" textAnchor="middle" className="fill-foreground text-xs">
            {line.joiner && <tspan className="fill-muted-foreground font-sans">{`${t(JOINER[line.joiner])} `}</tspan>}
            <tspan className="font-mono">{line.status}</tspan>
          </text>
        ))
      )}
      {state.kind === "continued" && figure !== undefined && (
        <text x={box.x + box.width / 2} y={top + lines.length * LINE_HEIGHT} dy="0.35em" textAnchor="middle" className="fill-muted-foreground text-[11px]">
          {t("start.state.continued", { figure })}
        </text>
      )}
      {state.step !== undefined && <StepBadge x={box.x + 2} y={box.y + 2} step={state.step} strong={lit} />}
    </g>
  );
}

function Transition({ placed, lit, dim }: { placed: PlacedTransition; lit: boolean; dim: boolean }) {
  const { transition, from, to, arrow, label } = placed;
  const line = LINE[transition.actor];
  return (
    <g className={cn("transition-opacity motion-reduce:transition-none", dim && "opacity-20")}>
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeDasharray={line.dash} strokeLinecap="round" className={cn(line.className, lit ? "stroke-[3]" : "stroke-[1.75]")} />
      <polygon points={arrow.map((point) => `${point.x},${point.y}`).join(" ")} className={ARROW_FILL[transition.actor]} />
      {transition.step !== undefined && <StepBadge x={label.x} y={label.y} step={transition.step} strong={lit} />}
    </g>
  );
}

/** One state diagram of the draft, drawn, with the draft's numbered descriptions beside it; a step lights up its part. */
export function LifecycleDiagram({ diagram, titleKey, continuedIn }: { diagram: Diagram; titleKey: string; continuedIn?: number }) {
  const id = useId();
  const placed = useMemo(() => placeDiagram(diagram), [diagram]);
  const [chosen, setChosen] = useState<number>();
  const [pointed, setPointed] = useState<number>();
  const active = pointed ?? chosen;

  const litStates = new Set<string>();
  if (active !== undefined) {
    for (const { state } of placed.states) if (state.step === active) litStates.add(state.id);
    for (const { transition } of placed.transitions) {
      if (transition.step !== active) continue;
      litStates.add(transition.to);
      if (transition.from !== "start") litStates.add(transition.from);
    }
  }
  const dimmed = (lit: boolean) => active !== undefined && !lit;
  const title = t(titleKey);

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            <a href={`${SPEC}#section-${diagram.section}`} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
              {t("start.source", { figure: diagram.figure, section: diagram.section })}
            </a>
          </p>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border bg-background/60 p-2">
          <svg role="img" aria-labelledby={`${id}-title`} aria-describedby={`${id}-steps`} viewBox={`0 0 ${placed.width} ${placed.height}`} className="mx-auto block h-auto w-full min-w-[34rem]" style={{ maxWidth: placed.width }}>
            {placed.states.map(({ state, box }) => (
              <StateBox key={state.id} state={state} box={box} lit={litStates.has(state.id)} dim={dimmed(litStates.has(state.id))} figure={continuedIn} />
            ))}
            {placed.starts.map(({ at, step }) => (
              <circle key={`${at.x},${at.y}`} cx={at.x} cy={at.y} r={5} className={cn("fill-foreground", dimmed(step === active) && "opacity-30")} />
            ))}
            {placed.transitions.map((transition) => {
              const lit = active !== undefined && transition.transition.step === active;
              return <Transition key={`${transition.transition.from}-${transition.transition.to}`} placed={transition} lit={lit} dim={dimmed(lit)} />;
            })}
          </svg>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-medium text-muted-foreground">{t("start.steps.title")}</h3>
        <ol id={`${id}-steps`} className="grid gap-x-6 gap-y-1 md:grid-cols-2" onMouseLeave={() => setPointed(undefined)}>
          {diagram.steps.map((step) => {
            const actors = actorsOf(diagram, step);
            const isActive = active === step;
            return (
              <li key={step}>
                <button
                  type="button"
                  aria-pressed={chosen === step}
                  onClick={() => setChosen((current) => (current === step ? undefined : step))}
                  onMouseEnter={() => setPointed(step)}
                  onFocus={() => setPointed(step)}
                  onBlur={() => setPointed(undefined)}
                  className={cn(
                    "flex w-full gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none",
                    isActive && "bg-muted",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold tabular-nums",
                      isActive ? "border-primary bg-primary text-primary-foreground" : "border-border",
                    )}
                  >
                    {step}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="sr-only">{t("start.steps.step", { step })}</span>
                    <span>{t(`start.step.${diagram.id}.${step}`)}</span>
                    {actors.length > 0 && <span className="text-xs text-muted-foreground">{actors.map((actor) => t(ACTOR[actor])).join(", ")}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
