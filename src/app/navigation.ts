import {
  ArrowLeftRight,
  BookOpen,
  Braces,
  Briefcase,
  Building2,
  Cable,
  Globe,
  House,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Radar,
  Search,
  Server,
  Settings,
  Terminal,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { ResourceType } from "@/rpp/core/types/resources";
import type { RppExtensionModule } from "@/rpp/extensions/ExtensionModule";
import { DENIC_RRI } from "@/rpp/extensions/modules/denicRri";
import { env } from "@/config/env";

export const APP_TITLE: string = env.appTitle;

export interface NavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  /** The object type the server has to offer for this screen to work. */
  requires?: ResourceType;
  /** What the screen is for, shown while it is not built yet. */
  purposeKey: string;
  experimental?: boolean;
  /**
   * The extension that defines the object of this screen, and that object. The item is only listed while the server
   * advertises the extension, and marked as offered while the extension is active and the object listed.
   */
  extension?: { module: RppExtensionModule; object: string };
  /** Screens that belong to this one, shown below it in the menu; their paths start with its path. */
  children?: readonly NavItem[];
}

export interface NavGroup {
  id: string;
  /** Undefined for the group that has no heading. */
  labelKey?: string;
  items: readonly NavItem[];
}

export const NAVIGATION: readonly NavGroup[] = [
  {
    id: "start",
    items: [
      { to: "/", labelKey: "nav.start.label", icon: House, purposeKey: "nav.start.purpose" },
      { to: "/references", labelKey: "nav.references.label", icon: BookOpen, purposeKey: "nav.references.purpose" },
    ],
  },
  {
    id: "registry",
    labelKey: "nav.group.registry",
    items: [
      { to: "/overview", labelKey: "nav.overview.label", icon: LayoutDashboard, purposeKey: "nav.overview.purpose", experimental: true },
      {
        to: "/domains",
        labelKey: "nav.domainNames.label",
        icon: Globe,
        requires: "domainName",
        purposeKey: "nav.domainNames.purpose",
        children: [{ to: "/domains/portfolio", labelKey: "nav.portfolio.label", icon: Briefcase, requires: "domainName", purposeKey: "nav.portfolio.purpose" }],
      },
      { to: "/contacts", labelKey: "nav.contacts.label", icon: UserRound, requires: "contact", purposeKey: "nav.contacts.purpose" },
      { to: "/hosts", labelKey: "nav.hosts.label", icon: Server, requires: "host", purposeKey: "nav.hosts.purpose" },
      {
        to: "/request-contacts",
        labelKey: "extensions.denicRri.nav.requestContacts",
        icon: Megaphone,
        purposeKey: "nav.requestContacts.purpose",
        extension: { module: DENIC_RRI, object: "requestContact" },
      },
      {
        to: "/organisations",
        labelKey: "nav.organisations.label",
        icon: Building2,
        requires: "organisation",
        purposeKey: "nav.organisations.purpose",
        children: [{ to: "/organisations/users", labelKey: "nav.users.label", icon: UsersRound, requires: "user", purposeKey: "nav.users.purpose" }],
      },
      { to: "/messages", labelKey: "nav.messages.label", icon: Inbox, requires: "message", purposeKey: "nav.messages.purpose" },
      { to: "/processes", labelKey: "nav.processes.label", icon: ListChecks, purposeKey: "nav.processes.purpose", experimental: true },
      { to: "/search", labelKey: "nav.search.label", icon: Search, purposeKey: "nav.search.purpose", experimental: true },
    ],
  },
  {
    id: "developer",
    labelKey: "nav.group.developer",
    items: [
      { to: "/developer/capabilities", labelKey: "nav.capabilities.label", icon: Radar, purposeKey: "nav.capabilities.purpose" },
      { to: "/developer/exchanges", labelKey: "nav.exchanges.label", icon: ArrowLeftRight, purposeKey: "nav.exchanges.purpose" },
      { to: "/developer/requests", labelKey: "nav.rawRequest.label", icon: Terminal, purposeKey: "nav.rawRequest.purpose" },
      { to: "/developer/schemas", labelKey: "nav.schemas.label", icon: Braces, purposeKey: "nav.schemas.purpose" },
      { to: "/developer/settings", labelKey: "nav.settings.label", icon: Settings, purposeKey: "nav.settings.purpose" },
    ],
  },
];

export const CONNECTION_ITEM: NavItem = {
  to: "/connection",
  labelKey: "nav.connection.label",
  icon: Cable,
  purposeKey: "nav.connection.purpose",
};

const withChildren = (item: NavItem): NavItem[] => [item, ...(item.children ?? []).flatMap(withChildren)];

/** Every screen of the menu, children included. */
export const ALL_ITEMS: readonly NavItem[] = [...NAVIGATION.flatMap((group) => group.items.flatMap(withChildren)), CONNECTION_ITEM];
