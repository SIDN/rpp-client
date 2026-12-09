import { SAVED_SEARCH_LIMIT } from "@/application/search/savedSearches";
import { categoriesOf, choiceOf, parseCategories, type DebugLogChoice } from "@/application/developer/serverDebugLog";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useSettings } from "@/app/settings-context";
import { MESSAGE_LIMITS } from "@/application/messages/messages";
import { PAGE_SIZES } from "@/application/processes/processList";
import { PageHeader, Section } from "@/components/common/layout";
import { PaletteChoice } from "@/components/common/PaletteChoice";
import { Callout } from "@/components/ui/callout";
import { Choice } from "@/components/ui/choice";
import { Field, Input, Select } from "@/components/ui/field";
import { SESSION_IDLE_MINUTES, TIMEOUT_SECONDS, type TimeDisplay } from "@/config/appSettings";
import { loadBookmarks } from "@/config/bookmarks";
import { defaultBookmark } from "@/config/defaultConnection";
import { getLocale, LOCALES, setLocale, t, type LocaleId } from "@/i18n";

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function parseTimeout(value: string): number | undefined {
  const seconds = Number(value);
  return value.trim() !== "" && Number.isInteger(seconds) && seconds >= TIMEOUT_SECONDS.min && seconds <= TIMEOUT_SECONDS.max ? seconds : undefined;
}

function parseSavedLimit(value: string): number | undefined {
  const count = Number(value);
  return value.trim() !== "" && Number.isInteger(count) && count >= SAVED_SEARCH_LIMIT.min && count <= SAVED_SEARCH_LIMIT.max ? count : undefined;
}

function parseIdle(value: string): number | undefined {
  const minutes = Number(value);
  return value.trim() !== "" && Number.isInteger(minutes) && minutes >= SESSION_IDLE_MINUTES.min && minutes <= SESSION_IDLE_MINUTES.max ? minutes : undefined;
}

/** The options of the person using this client: which connection to start with, and how screens show things. */
export function ClientPage() {
  const { settings, update } = useSettings();
  const [bookmarks] = useState(() => loadBookmarks());
  const chosen = defaultBookmark(settings, bookmarks);
  const needsPassword = chosen?.profile.auth.type === "basic";
  const [doh, setDoh] = useState(settings.dohEndpoint);
  const [timeout, setTimeoutText] = useState(String(settings.requestTimeoutSeconds));
  const timeoutError = parseTimeout(timeout) === undefined ? t("client.timeout.invalid", { min: TIMEOUT_SECONDS.min, max: TIMEOUT_SECONDS.max }) : undefined;
  const [idle, setIdleText] = useState(String(settings.sessionIdleMinutes));
  const idleError = parseIdle(idle) === undefined ? t("client.idle.invalid", { min: SESSION_IDLE_MINUTES.min, max: SESSION_IDLE_MINUTES.max }) : undefined;
  const [savedLimit, setSavedLimit] = useState(String(settings.savedSearchLimit));
  const savedLimitError = parseSavedLimit(savedLimit) === undefined ? t("client.savedSearches.invalid", { min: SAVED_SEARCH_LIMIT.min, max: SAVED_SEARCH_LIMIT.max }) : undefined;
  const dohError = isHttpsUrl(doh.trim()) ? undefined : t("client.dns.invalid");

  return (
    <>
      <PageHeader title={t("client.page.title")} description={t("client.page.description")} />

      <Section id="connection" title={t("client.connection.title")}>
        <div className="flex max-w-xl flex-col gap-6">
          <Field label={t("client.connection.default")} hint={t("client.connection.defaultHint")}>
            {(control) => (
              <Select
                {...control}
                value={chosen?.id ?? ""}
                disabled={bookmarks.length === 0}
                onChange={(event) => update({ defaultBookmarkId: event.target.value === "" ? undefined : event.target.value })}
              >
                <option value="">{bookmarks.length === 0 ? t("client.connection.empty") : t("client.connection.none")}</option>
                {bookmarks.map((bookmark) => (
                  <option key={bookmark.id} value={bookmark.id}>
                    {bookmark.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {bookmarks.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("client.connection.saveLinkStart")} <Link to="/connection" className="underline">{t("client.connection.screenLink")}</Link> {t("client.connection.saveLinkEnd")}
            </p>
          )}
          {chosen && (
            <p className="text-sm text-muted-foreground">
              <code>{chosen.profile.baseUrl}</code>, {chosen.profile.auth.type === "basic" ? t("client.connection.user", { username: chosen.profile.auth.username }) : t("client.connection.noAuthentication")}.
            </p>
          )}
          <Field label={t("client.timeout.label")} hint={t("client.timeout.hint")} error={timeoutError}>
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={TIMEOUT_SECONDS.min}
                max={TIMEOUT_SECONDS.max}
                step={1}
                className="max-w-32"
                value={timeout}
                onChange={(event) => {
                  setTimeoutText(event.target.value);
                  const seconds = parseTimeout(event.target.value);
                  if (seconds !== undefined) update({ requestTimeoutSeconds: seconds });
                }}
                onBlur={() => {
                  if (parseTimeout(timeout) === undefined) setTimeoutText(String(settings.requestTimeoutSeconds));
                }}
              />
            )}
          </Field>
          <Field label={t("client.idle.label")} hint={t("client.idle.hint")} error={idleError}>
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={SESSION_IDLE_MINUTES.min}
                max={SESSION_IDLE_MINUTES.max}
                step={1}
                className="max-w-32"
                value={idle}
                onChange={(event) => {
                  setIdleText(event.target.value);
                  const minutes = parseIdle(event.target.value);
                  if (minutes !== undefined) update({ sessionIdleMinutes: minutes });
                }}
                onBlur={() => {
                  if (parseIdle(idle) === undefined) setIdleText(String(settings.sessionIdleMinutes));
                }}
              />
            )}
          </Field>
          <Choice
            type="checkbox"
            label={t("client.autoConnect.label")}
            hint={t("client.autoConnect.hint")}
            checked={settings.autoConnect}
            disabled={chosen === undefined}
            onChange={(event) => update({ autoConnect: event.target.checked })}
          />
          {settings.autoConnect && needsPassword && (
            <Callout tone="warning" title={t("client.autoConnect.passwordTitle")}>
              {t("client.autoConnect.passwordHint")}
            </Callout>
          )}
        </div>
      </Section>

      <Section id="dns" title={t("client.dns.title")}>
        <div className="flex max-w-xl flex-col gap-6">
          <Field
            label={t("client.dns.server")}
            hint={t("client.dns.serverHint")}
            error={dohError}
          >
            {(control) => (
              <Input
                {...control}
                type="url"
                spellCheck={false}
                value={doh}
                onChange={(event) => {
                  setDoh(event.target.value);
                  const value = event.target.value.trim();
                  if (isHttpsUrl(value)) update({ dohEndpoint: value });
                }}
                onBlur={() => {
                  if (!isHttpsUrl(doh.trim())) setDoh(settings.dohEndpoint);
                }}
              />
            )}
          </Field>
        </div>
      </Section>

      <ServerDebugLogSection />

      <Section id="display" title={t("client.display.title")}>
        <div className="flex max-w-xl flex-col gap-6">
          <Field label={t("client.language.label")} hint={t("client.language.hint")}>
            {(control) => (
              <Select {...control} value={getLocale()} onChange={(event) => setLocale(event.target.value as LocaleId)}>
                {LOCALES.map((locale) => (
                  <option key={locale.id} value={locale.id} lang={locale.id}>
                    {locale.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <PaletteChoice />
          <Field label={t("client.display.timeZone")} hint={t("client.display.timeZoneHint")}>
            {(control) => (
              <Select {...control} value={settings.timeDisplay} onChange={(event) => update({ timeDisplay: event.target.value as TimeDisplay })}>
                <option value="local">{t("client.display.localTime")}</option>
                <option value="utc">{t("client.display.utc")}</option>
              </Select>
            )}
          </Field>
          <Field label={t("client.display.messageLimit")} hint={t("client.display.messageLimitHint")}>
            {(control) => (
              <Select {...control} value={settings.messageLimit} onChange={(event) => update({ messageLimit: Number(event.target.value) })}>
                {MESSAGE_LIMITS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("client.savedSearches.label")} hint={t("client.savedSearches.hint")} error={savedLimitError}>
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={SAVED_SEARCH_LIMIT.min}
                max={SAVED_SEARCH_LIMIT.max}
                step={1}
                className="max-w-32"
                value={savedLimit}
                onChange={(event) => {
                  setSavedLimit(event.target.value);
                  const count = parseSavedLimit(event.target.value);
                  if (count !== undefined) update({ savedSearchLimit: count });
                }}
                onBlur={() => {
                  if (parseSavedLimit(savedLimit) === undefined) setSavedLimit(String(settings.savedSearchLimit));
                }}
              />
            )}
          </Field>
          <Field label={t("client.display.processPageSize")} hint={t("client.display.processPageSizeHint")}>
            {(control) => (
              <Select {...control} value={settings.processPageSize} onChange={(event) => update({ processPageSize: Number(event.target.value) })}>
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </Section>
    </>
  );
}

/** Asking the server for the log of each request (`RPP-Debug`); a feature of the proxy server, not of RPP. */
function ServerDebugLogSection() {
  const { settings, update } = useSettings();
  const [choice, setChoice] = useState<DebugLogChoice>(() => choiceOf(settings.serverDebugCategories));
  const [custom, setCustom] = useState(() => (choiceOf(settings.serverDebugCategories) === "custom" ? settings.serverDebugCategories.join(", ") : ""));
  const parsed = parseCategories(custom);
  const customError = parsed.ok ? undefined : t("client.serverDebug.customInvalid", { categories: parsed.invalid.join(" ") });

  return (
    <Section id="server-debug-log" title={t("client.serverDebug.title")} description={t("client.serverDebug.description")}>
      <div className="flex max-w-xl flex-col gap-6">
        <Field label={t("client.serverDebug.label")} hint={t("client.serverDebug.hint")}>
          {(control) => (
            <Select
              {...control}
              value={choice}
              onChange={(event) => {
                const next = event.target.value as DebugLogChoice;
                setChoice(next);
                if (next !== "custom") update({ serverDebugCategories: categoriesOf(next) });
                else if (parsed.ok) update({ serverDebugCategories: parsed.categories });
              }}
            >
              <option value="off">{t("client.serverDebug.off")}</option>
              <option value="wire">{t("client.serverDebug.wire")}</option>
              <option value="proxy">{t("client.serverDebug.proxy")}</option>
              <option value="custom">{t("client.serverDebug.custom")}</option>
            </Select>
          )}
        </Field>
        {choice === "custom" && (
          <Field label={t("client.serverDebug.customLabel")} hint={t("client.serverDebug.customHint")} error={customError}>
            {(control) => (
              <Input
                {...control}
                spellCheck={false}
                autoComplete="off"
                placeholder="wire, proxy"
                value={custom}
                onChange={(event) => {
                  setCustom(event.target.value);
                  const next = parseCategories(event.target.value);
                  if (next.ok) update({ serverDebugCategories: next.categories });
                }}
              />
            )}
          </Field>
        )}
        {settings.serverDebugCategories.length > 0 && (
          <Callout tone="warning" title={t("client.serverDebug.warningTitle")}>
            {t("client.serverDebug.warning")}
          </Callout>
        )}
      </div>
    </Section>
  );
}
