import { CircleAlert } from "lucide-react";
import { useEffect, useRef, type MouseEvent } from "react";
import { t } from "@/i18n";
import { fieldIdOf, goToField } from "./fieldIds";
import type { FormIssue } from "./formIssues";

/**
 * Every problem of a form in one place, above its fields: each one with the way to its field as breadcrumbs, whose
 * steps are links to that part of the form. It takes focus when it first appears after a send, so that the person
 * hears what stops the request.
 */
export function IssueSummary({
  issues,
  idPrefix,
  focusKey,
}: {
  issues: readonly FormIssue[];
  idPrefix: string;
  /** Changes on each attempt to send. */ focusKey: number;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusKey > 0) heading.current?.focus();
  }, [focusKey]);
  if (issues.length === 0) return null;

  const follow = (keys: readonly string[]) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    goToField(idPrefix, keys);
  };

  return (
    <div role="region" aria-labelledby={`${idPrefix}-issues`} className="rounded-md border-l-4 border-danger bg-danger-soft px-4 py-3 text-danger-ink">
      <h3 id={`${idPrefix}-issues`} ref={heading} tabIndex={-1} className="flex items-center gap-2 text-base font-semibold focus:outline-none">
        <CircleAlert aria-hidden className="size-5 shrink-0" />
        {t("dynamic.issues.title", { count: issues.length })}
      </h3>
      <ul className="mt-2 flex flex-col gap-2">
        {issues.map((item, index) => (
          <li key={index} className="flex flex-col gap-0.5">
            <nav aria-label={t("dynamic.issues.location")}>
              <ol className="flex flex-wrap items-center gap-x-1 text-sm">
                {item.steps.map((step, position) => {
                  const last = position === item.steps.length - 1;
                  return (
                    <li key={position} className="flex items-center gap-1">
                      {position > 0 && (
                        <span aria-hidden className="text-danger-ink/60">
                          ›
                        </span>
                      )}
                      <a
                        href={`#${fieldIdOf(idPrefix, step.keys)}`}
                        onClick={follow(step.keys)}
                        aria-current={last ? "location" : undefined}
                        className={last ? "font-semibold underline underline-offset-2" : "underline decoration-dotted underline-offset-2"}
                      >
                        {step.label}
                      </a>
                    </li>
                  );
                })}
              </ol>
            </nav>
            <p className="text-sm">
              {item.message}
              {item.keys.length > 0 && <code className="ml-2 text-xs opacity-75">/{item.keys.join("/")}</code>}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
