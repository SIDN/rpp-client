import { NavLink } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen, Shapes } from "lucide-react";
import { useUnknownObjectTypes } from "@/features/dynamic/dynamicHooks";
import { humanizeIdentifier } from "@/lib/humanize";
import { objectSupport } from "@/application/capability";
import { useExtensionActivation, useExtensionObjectSupport } from "@/features/extensions/useExtension";
import { APP_TITLE, CONNECTION_ITEM, NAVIGATION, type NavItem } from "@/app/navigation";
import { useDiscoveryState } from "@/app/discovery-context";
import { CapabilityMark } from "@/components/protocol/capability-mark";
import { Logo } from "@/components/common/Logo";
import { cn } from "@/lib/utils";
import { t } from "@/i18n";

/** Collapsing only applies on a wide screen: the drawer of a narrow one always shows the labels. */
function SidebarLink({ item, collapsed, child = false }: { item: NavItem; collapsed: boolean; child?: boolean }) {
  const discovery = useDiscoveryState();
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      // A screen with children is only the current one on its own path, not on theirs.
      end={item.to === "/" || item.children !== undefined}
      title={collapsed ? `${t(item.labelKey)}${item.experimental ? ` (${t("nav.experimental")})` : ""}` : undefined}
      aria-label={item.experimental ? `${t(item.labelKey)} ${t("nav.experimental")}` : undefined}
      className={({ isActive }) =>
        cn(
          "relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-active focus-visible:outline-accent",
          child && "h-8 pl-10",
          collapsed && "lg:justify-center lg:px-0",
          isActive && "bg-sidebar-active text-white shadow-[inset_3px_0_0_var(--accent)]",
        )
      }
    >
      <Icon aria-hidden className={cn("size-4 shrink-0", collapsed && (child ? "lg:size-4" : "lg:size-5"))} />
      <span className={cn("flex-1 truncate", collapsed && "lg:sr-only")}>{t(item.labelKey)}</span>
      {item.experimental && (
        <span className={cn("shrink-0 rounded border border-sidebar-border px-1.5 py-0.5 text-xs text-sidebar-muted", collapsed && "lg:sr-only")}>
          {t("nav.experimental")}
        </span>
      )}
      {item.requires && (
        <CapabilityMark support={objectSupport(discovery, item.requires)} className={cn("text-sidebar-muted", collapsed && "lg:absolute lg:top-1 lg:right-1.5")} />
      )}
      {item.extension && <ExtensionMark extension={item.extension} collapsed={collapsed} />}
    </NavLink>
  );
}

function ExtensionMark({ extension, collapsed }: { extension: NonNullable<NavItem["extension"]>; collapsed: boolean }) {
  const support = useExtensionObjectSupport(extension.module, extension.object);
  return <CapabilityMark support={support} className={cn("text-sidebar-muted", collapsed && "lg:absolute lg:top-1 lg:right-1.5")} />;
}

/** A screen of an extension is listed only while the server advertises that extension, in whatever version. */
function ExtensionNavEntry({ item, extension, collapsed }: { item: NavItem; extension: NonNullable<NavItem["extension"]>; collapsed: boolean }) {
  const activation = useExtensionActivation(extension.module);
  if (activation === undefined || activation.status === "not-advertised") return null;
  return <SidebarLink item={item} collapsed={collapsed} />;
}

function NavEntry({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  return item.extension ? <ExtensionNavEntry item={item} extension={item.extension} collapsed={collapsed} /> : <SidebarLink item={item} collapsed={collapsed} />;
}

/**
 * The object types the server offers that this client has no screen made for. Each leads to the generic screen, whose
 * forms are built from the server's schema; listed only while the server says it offers them.
 */
function DynamicObjectEntries({ collapsed }: { collapsed: boolean }) {
  const types = useUnknownObjectTypes();
  return types.map((type) => {
    const label = humanizeIdentifier(type);
    return (
      <NavLink
        key={type}
        to={`/objects/${encodeURIComponent(type)}`}
        title={collapsed ? label : t("ui.sidebar.generatedObject", { type })}
        className={({ isActive }) =>
          cn(
            "relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-active focus-visible:outline-accent",
            collapsed && "lg:justify-center lg:px-0",
            isActive && "bg-sidebar-active text-white shadow-[inset_3px_0_0_var(--accent)]",
          )
        }
      >
        <Shapes aria-hidden className={cn("size-4 shrink-0", collapsed && "lg:size-5")} />
        <span className={cn("flex-1 truncate", collapsed && "lg:sr-only")}>{label}</span>
        <CapabilityMark support="offered" className={cn("text-sidebar-muted", collapsed && "lg:absolute lg:top-1 lg:right-1.5")} />
      </NavLink>
    );
  });
}

export function Sidebar({ id, className, collapsed, onToggleCollapsed }: { id: string; className?: string; collapsed: boolean; onToggleCollapsed: () => void }) {
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside id={id} className={cn("flex w-72 flex-col gap-6 bg-sidebar px-4 py-5 text-sidebar-foreground lg:w-[var(--sidebar-width)]", collapsed && "lg:px-2", className)}>
      <div className={cn("flex items-center gap-3 px-1", collapsed && "lg:justify-center lg:px-0")}>
        <Logo className="size-9 text-sidebar-foreground" />
        <span className={cn("text-base font-semibold tracking-tight text-white", collapsed && "lg:sr-only")}>{APP_TITLE}</span>
      </div>

      <nav aria-label={t("ui.sidebar.primary")} className="flex flex-1 flex-col gap-5 overflow-y-auto overflow-x-hidden">
        {NAVIGATION.map((group, index) => (
          <div
            key={group.id}
            role="group"
            aria-label={group.labelKey ? t(group.labelKey) : undefined}
            className={cn("flex flex-col gap-0.5", collapsed && index > 0 && "lg:border-t lg:border-sidebar-border lg:pt-3")}
          >
            {group.labelKey && (
              <p aria-hidden className={cn("px-3 pb-1 text-sm font-medium text-sidebar-muted", collapsed && "lg:hidden")}>
                {t(group.labelKey)}
              </p>
            )}
            {group.items.map((item) =>
              item.children ? (
                <div key={item.to} className="flex flex-col gap-0.5">
                  <SidebarLink item={item} collapsed={collapsed} />
                  <ul aria-label={t(item.labelKey)} className={cn("relative flex flex-col gap-0.5 before:absolute before:inset-y-1 before:left-5 before:w-px before:bg-sidebar-border", collapsed && "lg:before:hidden")}>
                    {item.children.map((child) => (
                      <li key={child.to}>
                        <SidebarLink item={child} collapsed={collapsed} child />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <NavEntry key={item.to} item={item} collapsed={collapsed} />
              ),
            )}
            {group.id === "registry" && <DynamicObjectEntries collapsed={collapsed} />}
          </div>
        ))}
      </nav>

      <div className="flex flex-col gap-0.5 border-t border-sidebar-border pt-4">
        <nav aria-label={t("ui.sidebar.server")}>
          <SidebarLink item={CONNECTION_ITEM} collapsed={collapsed} />
        </nav>
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-controls={id}
          aria-label={t(collapsed ? "ui.sidebar.expand" : "ui.sidebar.collapse")}
          title={t(collapsed ? "ui.sidebar.expand" : "ui.sidebar.collapse")}
          onClick={onToggleCollapsed}
          className={cn(
            "hidden h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-active hover:text-sidebar-foreground focus-visible:outline-accent lg:flex",
            collapsed && "lg:justify-center lg:px-0",
          )}
        >
          <Toggle aria-hidden className={cn("size-4 shrink-0", collapsed && "lg:size-5")} />
          <span className={cn("flex-1 truncate text-left", collapsed && "lg:sr-only")}>{t("ui.sidebar.collapse")}</span>
        </button>
      </div>
    </aside>
  );
}
