import type { LucideIcon } from "lucide-react";
import {
  CalendarIcon,
  ChevronRightIcon,
  IndianRupee,
  FileTextIcon,
  LayoutGridIcon,
  MenuIcon,
  SettingsIcon,
  UserIcon,
  XIcon,
  LogOutIcon,
  Loader2,
  Award,
  MessageSquarePlus,
  MessageSquare,
  ShieldCheck,
  Building2,
  CalendarDays,
  BadgePercent,
  ScrollText,
  Users,
  UserCheck,
  UserPlus,
  KanbanSquare,
  FileSpreadsheet,
} from "lucide-react";
import { memo, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/useAuth";
import api from "../api/axios";
import logo from "../assets/favicon.png";
import InstallPwaButton from "./InstallPwaButton";

type NavChild = {
  name: string;
  href: string;
  icon: LucideIcon;
};

type NavAccent = "blue" | "amber" | "teal" | "emerald" | "cyan" | "sky" | "violet" | "slate";

const NAV_ACCENT_STYLES: Record<
  NavAccent,
  { activeRow: string; activeBar: string; icon: string; dot: string }
> = {
  blue: {
    activeRow: "bg-blue-500/15 text-blue-200 font-medium",
    activeBar: "bg-blue-400",
    icon: "text-blue-400",
    dot: "bg-blue-400",
  },
  amber: {
    activeRow: "bg-amber-500/15 text-amber-200 font-medium",
    activeBar: "bg-amber-400",
    icon: "text-amber-400",
    dot: "bg-amber-400",
  },
  teal: {
    activeRow: "bg-teal-500/15 text-teal-200 font-medium",
    activeBar: "bg-teal-400",
    icon: "text-teal-400",
    dot: "bg-teal-400",
  },
  emerald: {
    activeRow: "bg-emerald-500/15 text-emerald-200 font-medium",
    activeBar: "bg-emerald-400",
    icon: "text-emerald-400",
    dot: "bg-emerald-400",
  },
  cyan: {
    activeRow: "bg-cyan-500/15 text-cyan-200 font-medium",
    activeBar: "bg-cyan-400",
    icon: "text-cyan-400",
    dot: "bg-cyan-400",
  },
  sky: {
    activeRow: "bg-sky-500/15 text-sky-200 font-medium",
    activeBar: "bg-sky-400",
    icon: "text-sky-400",
    dot: "bg-sky-400",
  },
  violet: {
    activeRow: "bg-violet-500/15 text-violet-200 font-medium",
    activeBar: "bg-violet-400",
    icon: "text-violet-400",
    dot: "bg-violet-400",
  },
  slate: {
    activeRow: "bg-white/10 text-white font-medium",
    activeBar: "bg-slate-300",
    icon: "text-slate-300",
    dot: "bg-slate-300",
  },
};

const NAV_APPLE_ICON_BG: Record<NavAccent, string> = {
  blue: "bg-[#007aff]",
  amber: "bg-[#ff9500]",
  teal: "bg-[#30b0c7]",
  emerald: "bg-[#34c759]",
  cyan: "bg-[#32ade6]",
  sky: "bg-[#007aff]",
  violet: "bg-[#5856d6]",
  slate: "bg-[#8e8e93]",
};

type NavGroup = {
  id: string;
  name: string;
  icon: LucideIcon;
  accent?: NavAccent;
  href?: string;
  children?: NavChild[];
};

interface SidebarProps {
  mobileOpen?: boolean;
  onMobileOpenChange?: (open: boolean) => void;
  chatUnread?: number;
  onChatUnreadChange?: (count: number) => void;
}

const Sidebar = ({
  mobileOpen: controlledMobileOpen,
  onMobileOpenChange,
  chatUnread: controlledChatUnread,
  onChatUnreadChange,
}: SidebarProps = {}) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isCbiRoute = pathname.startsWith("/cbi");
  const [fetchedName, setFetchedName] = useState("");
  const [fetchedCode, setFetchedCode] = useState("");
  const [openAtPath, setOpenAtPath] = useState<string | null>(null);
  const isMobileControlled =
    typeof controlledMobileOpen === "boolean" && typeof onMobileOpenChange === "function";
  const mobileOpen = isMobileControlled ? controlledMobileOpen : openAtPath === pathname;
  const setMobileOpen = (open: boolean) => {
    if (isMobileControlled) {
      onMobileOpenChange(open);
    } else {
      setOpenAtPath(open ? pathname : null);
    }
  };
  const [internalChatUnread, setInternalChatUnread] = useState(0);
  const chatUnread =
    typeof controlledChatUnread === "number" ? controlledChatUnread : internalChatUnread;
  const { user, logout, loading } = useAuth();

  // Sync unread chat count from the shared Layout notification poller instead of running a duplicate timer
  useEffect(() => {
    if (!user || typeof controlledChatUnread === "number") return;
    const handleUnreadSync = (event: Event) => {
      const nextCount = Number((event as CustomEvent<number>).detail ?? 0);
      setInternalChatUnread(nextCount);
      onChatUnreadChange?.(nextCount);
    };
    window.addEventListener("DS_CHAT_UNREAD_SYNC", handleUnreadSync);
    return () => {
      window.removeEventListener("DS_CHAT_UNREAD_SYNC", handleUnreadSync);
    };
  }, [user, controlledChatUnread, onChatUnreadChange]);

  useEffect(() => {
    api.get("/profile")
      .then(({ data }) => {
        if (data && data.firstName) {
          setFetchedName(`${data.firstName} ${data.lastName || ""}`.trim());
        }
        if (data && data.employeeCode) {
          setFetchedCode(data.employeeCode);
        }
      })
      .catch(() => { });
  }, []);

  const role = user?.role;
  const isAdmin = role === "ADMIN";
  const formattedEmailName = user?.email ? user.email.split("@")[0] : "";
  const userName =
    fetchedName || user?.name || formattedEmailName;

  const navGroups: NavGroup[] = useMemo(() => {
    const dtrParentGroup: NavGroup = {
      id: "dtr",
      name: "DTR",
      href: "/cbi/dtr",
      icon: FileSpreadsheet,
      accent: "blue",
    };

    if (isCbiRoute) {
      const cbiGroups: NavGroup[] = [
        {
          id: "cbi-dashboard",
          name: "Executive Overview",
          href: "/cbi/dashboard",
          icon: LayoutGridIcon,
          accent: "teal",
        },
        {
          id: "cbi-clients",
          name: "Client Master",
          href: "/cbi/clients",
          icon: Building2,
          accent: "blue",
        },
        {
          id: "cbi-onboarding",
          name: "Client Onboard",
          href: "/cbi/onboarding",
          icon: UserPlus,
          accent: "emerald",
        },
        {
          id: "cbi-portfolio-review",
          name: "Portfolio Review",
          href: "/cbi/portfolio-review",
          icon: UserCheck,
          accent: "violet",
        },
        dtrParentGroup,
        ...(isAdmin
          ? [
              {
                id: "cbi-authorization",
                name: "Roles Authorization",
                href: "/cbi/authorization",
                icon: ShieldCheck,
                accent: "amber" as NavAccent,
              },
              {
                id: "cbi-activity-logs",
                name: "Activity Logs",
                href: "/cbi/activity-logs",
                icon: ScrollText,
                accent: "cyan" as NavAccent,
              },
            ]
          : []),
      ];
      return cbiGroups;
    }

    return [
      {
        id: "dashboard",
        name: "Dashboard",
        href: "/dashboard",
        icon: LayoutGridIcon,
        accent: "blue",
      },
      {
        id: "tasks",
        name: "Dojo",
        href: "/tasks",
        icon: KanbanSquare,
        accent: "amber",
      },
      {
        id: "chat",
        name: "Team Chat",
        href: "/chat",
        icon: MessageSquare,
        accent: "sky",
      },
      ...(isAdmin
        ? [
            {
              id: "workforce",
              name: "Workforce",
              icon: Users,
              accent: "teal" as NavAccent,
              children: [
                { name: "Employees", href: "/employees", icon: UserIcon },
                { name: "Department", href: "/departments", icon: Building2 },
                { name: "Holidays", href: "/holidays", icon: CalendarDays },
              ],
            },
          ]
        : []),
      ...(isAdmin
        ? [
            {
              id: "payroll",
              name: "Payroll & Finance",
              icon: IndianRupee,
              accent: "emerald" as NavAccent,
              children: [
                { name: "Payslips", href: "/payslips", icon: IndianRupee },
                { name: "Incentive", href: "/incentives", icon: BadgePercent },
              ],
            },
          ]
        : [
            {
              id: "payslips",
              name: "Payslips",
              href: "/payslips",
              icon: IndianRupee,
              accent: "emerald" as NavAccent,
            },
          ]),
      {
        id: "time-leave",
        name: "Time & Leave",
        icon: CalendarIcon,
        accent: "emerald",
        children: [
          { name: "Attendance", href: "/attendance", icon: CalendarIcon },
          { name: "Leave", href: "/leave", icon: FileTextIcon },
        ],
      },
      {
        id: "performance",
        name: "Performance",
        icon: Award,
        accent: "cyan",
        children: [
          {
            name: isAdmin ? "KPA & Appraisal" : "My KPA Scorecard",
            href: isAdmin ? "/kpa" : "/kpa/scorecard",
            icon: Award,
          },
          { name: "Feedback", href: "/feedback", icon: MessageSquarePlus },
        ],
      },
      ...(isAdmin
        ? [
            {
              id: "administration",
              name: "Administration",
              icon: ShieldCheck,
              accent: "violet" as NavAccent,
              children: [
                { name: "Authorization", href: "/authorization", icon: ShieldCheck },
                { name: "Activity Logs", href: "/activity-logs", icon: ScrollText },
                { name: "Settings", href: "/settings", icon: SettingsIcon },
              ],
            },
          ]
        : [
            {
              id: "settings",
              name: "Settings",
              href: "/settings",
              icon: SettingsIcon,
              accent: "slate" as NavAccent,
            },
          ]),
    ];
  }, [isCbiRoute, isAdmin]);

  const activeGroupIds = useMemo(() => {
    const active: Record<string, boolean> = {};
    navGroups.forEach((g) => {
      const matchesGroupHref = Boolean(g.href && pathname.startsWith(g.href));
      const matchesChild = Boolean(
        g.children?.some((c) =>
          c.href === "/dashboard" ? pathname === c.href : pathname.startsWith(c.href)
        )
      );
      if (matchesGroupHref || matchesChild) {
        active[g.id] = true;
      }
    });
    return active;
  }, [navGroups, pathname]);

  // Track expanded parent menus with route-aware overrides so active groups auto-open without effects
  const [stickyOpen, setStickyOpen] = useState<Record<string, boolean>>({});
  const [menuOverrides, setMenuOverrides] = useState<{ path: string; map: Record<string, boolean> }>({
    path: pathname,
    map: {},
  });

  const currentPathOverrides = menuOverrides.path === pathname ? menuOverrides.map : {};
  const openMenus: Record<string, boolean> = {};
  navGroups.forEach((g) => {
    openMenus[g.id] = currentPathOverrides[g.id] ?? (activeGroupIds[g.id] || stickyOpen[g.id] || false);
  });

  const toggleMenu = (groupId: string) => {
    const currentlyOpen = openMenus[groupId] ?? false;
    const nextOpen = !currentlyOpen;
    setStickyOpen((prev) => ({
      ...prev,
      [groupId]: nextOpen,
    }));
    setMenuOverrides({
      path: pathname,
      map: {
        ...currentPathOverrides,
        [groupId]: nextOpen,
      },
    });
  };

  const handlePortalSwitch = (targetPath: string) => {
    setMobileOpen(false);
    navigate(targetPath);
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const sidebarContent = (
    <>
      <div className="px-5 pt-5 pb-4 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={logo}
              alt="D&S Investment Logo"
              className="w-8 h-8 rounded-lg object-contain bg-white/10 p-0.5 shrink-0 border border-white/10"
            />
            <div className="min-w-0">
              <p className="font-semibold text-sm text-white leading-none">
                DS Nexus
              </p>
              <p className="text-xs text-slate-400 truncate mt-1">
                Employee Management
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1 transition-colors cursor-pointer"
            aria-label="Close sidebar"
          >
            <XIcon size={20} />
          </button>
        </div>
      </div>

      {userName && (
        <div className="mx-3 mt-4 mb-1 p-3 rounded-lg bg-slate-800/70 border border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-blue-600/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <span className="text-blue-200 text-xs font-semibold">
                {userName.charAt(0).toUpperCase()}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-100 truncate">
                {userName}
              </p>
              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                <p className="text-xs text-slate-400 truncate">
                  {isAdmin ? "Administrator" : "Employee"}
                </p>
                {(fetchedCode || user?.employeeCode) && (
                  <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-300 font-mono text-[11px] font-medium border border-teal-500/25">
                    #{fetchedCode || user?.employeeCode}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Portal Switcher Button */}
      <div className="mx-3 mt-3 mb-1">
        {isCbiRoute ? (
          <button
            type="button"
            onClick={() => handlePortalSwitch("/dashboard")}
            className="w-full text-left group flex flex-col p-3 rounded-lg bg-blue-600/15 border border-blue-400/30 hover:bg-blue-600/25 hover:border-blue-400/50 transition-[background-color,border-color,transform] duration-150 cursor-pointer active:scale-[0.98]"
            title="Return to Employee Management System"
          >
            <div className="flex items-center justify-between w-full">
              <p className="text-sm font-medium text-white">
                DS Nexus HR & EMS
              </p>
              <span className="text-xs font-medium text-blue-300 group-hover:-translate-x-0.5 transition-transform">
                Return
              </span>
            </div>
            <p className="text-xs text-slate-300 truncate mt-1">
              Workforce, attendance & payroll
            </p>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handlePortalSwitch("/cbi/dashboard")}
            className="w-full text-left group flex flex-col p-3 rounded-lg bg-teal-500/15 border border-teal-400/30 hover:bg-teal-500/25 hover:border-teal-400/50 transition-[background-color,border-color,transform] duration-150 cursor-pointer active:scale-[0.98]"
            title="Launch Client & Business Intelligence Dashboard"
          >
            <div className="flex items-center justify-between w-full">
              <p className="text-sm font-medium text-white">
                Client & Business Intel
              </p>
              <ChevronRightIcon className="size-4 text-teal-300 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-xs text-slate-300 truncate mt-1">
              Open CBI wealth portal
            </p>
          </button>
        )}
      </div>

      <div className="px-5 pt-5 pb-2">
        <p className="text-xs font-medium text-slate-400">
          Navigation
        </p>
      </div>

      <nav
        className="flex-1 px-3 space-y-1 overflow-y-auto"
        aria-label="Main navigation"
      >
        {loading ? (
          <div className="flex items-center gap-2 p-3 text-slate-400">
            <Loader2 className="animate-spin w-4 h-4" />
            <span className="text-sm">Loading...</span>
          </div>
        ) : (
          navGroups.map((group) => {
            const Icon = group.icon;
            const accent = NAV_ACCENT_STYLES[group.accent || "blue"];
            const hasChildren = Boolean(group.children && group.children.length > 0);

            // Standalone direct item (e.g. Dashboard or CBI items)
            if (!hasChildren && group.href) {
              const isActive =
                group.href === "/dashboard" || group.href === "/cbi/dashboard"
                  ? pathname === group.href
                  : pathname.startsWith(group.href);

              return (
                <Link
                  key={group.id}
                  to={group.href}
                  onClick={() => setMobileOpen(false)}
                  className={`group flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm transition-[background-color,color] duration-150 relative ${isActive
                    ? accent.activeRow
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                    }`}
                >
                  {isActive && (
                    <div className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full ${accent.activeBar}`} />
                  )}
                  <Icon
                    className={`size-4 shrink-0 transition-colors ${isActive
                      ? accent.icon
                      : "text-slate-400 group-hover:text-slate-200"
                      }`}
                  />
                  <span className="flex-1 truncate">{group.name}</span>
                  {group.id === "chat" && chatUnread > 0 && (
                    <span className="bg-emerald-500 text-white text-[11px] font-mono font-medium px-1.5 py-0.5 rounded-md">
                      {chatUnread}
                    </span>
                  )}
                  {isActive && (
                    <ChevronRightIcon className={`size-4 ${accent.icon}`} />
                  )}
                </Link>
              );
            }

            // Parent Menu with expandable children
            const isGroupActive = Boolean(
              (group.href && pathname.startsWith(group.href)) ||
                group.children?.some((child) =>
                  child.href === "/dashboard"
                    ? pathname === child.href
                    : pathname.startsWith(child.href)
                )
            );
            const isExactParentActive = Boolean(group.href && pathname === group.href);
            const isOpen = Boolean(openMenus[group.id]);

            return (
              <div key={group.id} className="space-y-1">
                {group.href ? (
                  <div
                    className={`group flex items-center gap-1 w-full h-9 px-3 rounded-lg text-sm transition-[background-color,color] duration-150 select-none ${isGroupActive
                      ? "text-white bg-white/8 font-medium"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                      }`}
                  >
                    <Link
                      to={group.href}
                      onClick={() => {
                        setMobileOpen(false);
                        setStickyOpen((prev) => ({ ...prev, [group.id]: true }));
                      }}
                      className="flex items-center gap-2.5 flex-1 min-w-0 h-full"
                    >
                      <Icon
                        className={`size-4 shrink-0 transition-colors ${isGroupActive
                          ? accent.icon
                          : "text-slate-400 group-hover:text-slate-200"
                          }`}
                      />
                      <span className={`truncate ${isExactParentActive ? "text-white font-semibold" : ""}`}>
                        {group.name}
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleMenu(group.id)}
                      aria-label={`Toggle ${group.name} submenu`}
                      className="flex items-center gap-1.5 shrink-0 p-1 rounded hover:bg-white/10 cursor-pointer"
                    >
                      <span className="text-[11px] font-mono text-slate-400 bg-white/5 px-1.5 py-0.5 rounded border border-white/10">
                        {group.children!.length}
                      </span>
                      <ChevronRightIcon
                        className={`size-3.5 transition-transform duration-150 ${isOpen
                          ? `rotate-90 ${accent.icon}`
                          : "text-slate-500 group-hover:text-slate-300"
                          }`}
                      />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleMenu(group.id)}
                    className={`group flex items-center gap-2.5 w-full h-9 px-3 rounded-lg text-sm transition-[background-color,color] duration-150 text-left select-none cursor-pointer ${isGroupActive
                      ? "text-white bg-white/8 font-medium"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                      }`}
                  >
                    <Icon
                      className={`size-4 shrink-0 transition-colors ${isGroupActive
                        ? accent.icon
                        : "text-slate-400 group-hover:text-slate-200"
                        }`}
                    />
                    <span className="flex-1 truncate">{group.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] font-mono text-slate-400 bg-white/5 px-1.5 py-0.5 rounded border border-white/10">
                        {group.children!.length}
                      </span>
                      <ChevronRightIcon
                        className={`size-3.5 transition-transform duration-150 ${isOpen
                          ? `rotate-90 ${accent.icon}`
                          : "text-slate-500 group-hover:text-slate-300"
                          }`}
                      />
                    </div>
                  </button>
                )}

                {/* Submenu Children */}
                <div
                  className={`overflow-hidden transition-[max-height,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${isOpen
                    ? "max-h-96 opacity-100 my-1"
                    : "max-h-0 opacity-0 pointer-events-none"
                    }`}
                >
                  <div className="ml-5 pl-3 border-l border-white/10 space-y-1 py-0.5">
                    {group.children!.map((child) => {
                      const ChildIcon = child.icon;
                      const isChildActive =
                        child.href === "/dashboard"
                          ? pathname === child.href
                          : pathname.startsWith(child.href);

                      return (
                        <Link
                          key={child.href}
                          to={child.href}
                          onClick={() => setMobileOpen(false)}
                          className={`group flex items-center gap-2.5 h-8 px-2.5 rounded-lg text-[13px] transition-[background-color,color] duration-150 relative ${isChildActive
                            ? accent.activeRow
                            : "text-slate-400 hover:text-white hover:bg-white/5"
                            }`}
                        >
                          {isChildActive && (
                            <div className={`absolute -left-3 top-1/2 -translate-y-1/2 w-1 h-4 rounded-r-full ${accent.activeBar}`} />
                          )}
                          <ChildIcon
                            className={`size-4 shrink-0 transition-colors ${isChildActive
                              ? accent.icon
                              : "text-slate-500 group-hover:text-slate-300"
                              }`}
                          />
                          <span className="flex-1 truncate">{child.name}</span>
                          {isChildActive && (
                            <div className={`w-1.5 h-1.5 rounded-full ${accent.dot} shrink-0`} />
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </nav>

      <div className="p-3 border-t border-white/10 space-y-1">
        <InstallPwaButton />
        <button
          onClick={handleLogout}
          className="flex items-center gap-2.5 w-full h-9 px-3 rounded-lg text-sm font-medium text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-[background-color,color] duration-150 cursor-pointer"
        >
          <LogOutIcon className="size-4 shrink-0" />
          <span>Log out</span>
        </button>
      </div>
    </>
  );

  const mobileLightDrawerContent = (
    <>
      <div className="apple-mobile-material border-b border-black/[0.08] px-4 h-[52px] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={logo}
            alt="D&S Investment Logo"
            className="w-7 h-7 rounded-lg object-contain bg-white p-0.5 shrink-0 border border-black/[0.08]"
          />
          <div className="min-w-0">
            <p className="font-semibold text-[15px] text-[#1d1d1f] leading-none">
              DS Nexus
            </p>
            <p className="text-[11px] text-[#6e6e73] truncate mt-0.5">
              {isCbiRoute ? "Client & Business Intel" : "Employee Management"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="w-8 h-8 rounded-full bg-black/[0.06] text-[#1d1d1f] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
          aria-label="Close navigation menu"
        >
          <XIcon size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {userName && (
          <div className="apple-mobile-inset-list p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-[#007aff]/12 text-[#007aff] flex items-center justify-center shrink-0 font-semibold text-base">
                {userName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#1d1d1f] truncate">
                  {userName}
                </p>
                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                  <p className="text-[13px] text-[#6e6e73] truncate">
                    {isAdmin ? "Administrator" : "Employee"}
                  </p>
                  {(fetchedCode || user?.employeeCode) && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#007aff]/10 text-[#0066cc] font-mono text-[11px] font-medium">
                      #{fetchedCode || user?.employeeCode}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <div>
          <p className="text-[12px] font-normal uppercase tracking-[0.02em] text-[#6e6e73] px-3 mb-1.5">
            Workspace
          </p>
          <div className="apple-mobile-inset-list">
            {isCbiRoute ? (
              <button
                type="button"
                onClick={() => handlePortalSwitch("/dashboard")}
                className="w-full flex items-center gap-3 px-3.5 min-h-[50px] text-left active:bg-black/[0.04] transition-colors cursor-pointer"
              >
                <span className="w-[29px] h-[29px] rounded-[7px] bg-[#007aff] text-white flex items-center justify-center shrink-0">
                  <LayoutGridIcon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium text-[#1d1d1f] truncate">
                    DS Nexus HR & EMS
                  </p>
                  <p className="text-[12px] text-[#6e6e73] truncate">
                    Return to employee portal
                  </p>
                </div>
                <ChevronRightIcon className="size-4 text-[#c7c7cc] shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handlePortalSwitch("/cbi/dashboard")}
                className="w-full flex items-center gap-3 px-3.5 min-h-[50px] text-left active:bg-black/[0.04] transition-colors cursor-pointer"
              >
                <span className="w-[29px] h-[29px] rounded-[7px] bg-[#00c7be] text-white flex items-center justify-center shrink-0">
                  <Building2 className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-medium text-[#1d1d1f] truncate">
                    Client & Business Intel
                  </p>
                  <p className="text-[12px] text-[#6e6e73] truncate">
                    Open CBI wealth portal
                  </p>
                </div>
                <ChevronRightIcon className="size-4 text-[#c7c7cc] shrink-0" />
              </button>
            )}
          </div>
        </div>

        <div>
          <p className="text-[12px] font-normal uppercase tracking-[0.02em] text-[#6e6e73] px-3 mb-1.5">
            Navigation
          </p>
          {loading ? (
            <div className="apple-mobile-inset-list p-4 flex items-center gap-2 text-[#6e6e73]">
              <Loader2 className="animate-spin w-4 h-4" />
              <span className="text-sm">Loading...</span>
            </div>
          ) : (
            <nav
              aria-label="Mobile navigation"
              className="apple-mobile-inset-list divide-y divide-black/[0.06]"
            >
              {navGroups.map((group) => {
                const Icon = group.icon;
                const iconBg = NAV_APPLE_ICON_BG[group.accent || "blue"];
                const hasChildren = Boolean(group.children && group.children.length > 0);

                if (!hasChildren && group.href) {
                  const isActive =
                    group.href === "/dashboard" || group.href === "/cbi/dashboard"
                      ? pathname === group.href
                      : pathname.startsWith(group.href);

                  return (
                    <Link
                      key={group.id}
                      to={group.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3.5 min-h-[46px] transition-colors ${
                        isActive
                          ? "bg-[#007aff]/[0.08] text-[#007aff] font-semibold"
                          : "text-[#1d1d1f] active:bg-black/[0.04]"
                      }`}
                    >
                      <span
                        className={`w-[29px] h-[29px] rounded-[7px] text-white flex items-center justify-center shrink-0 ${iconBg}`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="flex-1 text-[15px] truncate">{group.name}</span>
                      {group.id === "chat" && chatUnread > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#ff3b30] text-white text-[11px] font-semibold font-mono">
                          {chatUnread}
                        </span>
                      )}
                      <ChevronRightIcon
                        className={`size-4 shrink-0 ${
                          isActive ? "text-[#007aff]" : "text-[#c7c7cc]"
                        }`}
                      />
                    </Link>
                  );
                }

                const isGroupActive = Boolean(
                  (group.href && pathname.startsWith(group.href)) ||
                    group.children?.some((child) =>
                      child.href === "/dashboard"
                        ? pathname === child.href
                        : pathname.startsWith(child.href)
                    )
                );
                const isOpen = Boolean(openMenus[group.id]);

                return (
                  <div key={group.id}>
                    {group.href ? (
                      <div
                        className={`flex items-center w-full px-3.5 min-h-[46px] transition-colors ${
                          isGroupActive
                            ? "bg-[#007aff]/[0.05] text-[#007aff] font-semibold"
                            : "text-[#1d1d1f] active:bg-black/[0.04]"
                        }`}
                      >
                        <Link
                          to={group.href}
                          onClick={() => {
                            setMobileOpen(false);
                            setStickyOpen((prev) => ({ ...prev, [group.id]: true }));
                          }}
                          className="flex items-center gap-3 flex-1 min-w-0 py-2"
                        >
                          <span
                            className={`w-[29px] h-[29px] rounded-[7px] text-white flex items-center justify-center shrink-0 ${iconBg}`}
                          >
                            <Icon className="size-4" />
                          </span>
                          <span className="flex-1 text-[15px] truncate">{group.name}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => toggleMenu(group.id)}
                          aria-label={`Toggle ${group.name} submenu`}
                          className="flex items-center gap-1 p-1.5 rounded-lg cursor-pointer"
                        >
                          <span className="text-[12px] font-mono text-[#8e8e93] mr-0.5">
                            {group.children!.length}
                          </span>
                          <ChevronRightIcon
                            className={`size-4 text-[#c7c7cc] transition-transform duration-150 ${
                              isOpen ? "rotate-90 text-[#007aff]" : ""
                            }`}
                          />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleMenu(group.id)}
                        className={`flex items-center gap-3 w-full px-3.5 min-h-[46px] text-left cursor-pointer transition-colors ${
                          isGroupActive
                            ? "bg-[#007aff]/[0.05] text-[#007aff] font-semibold"
                            : "text-[#1d1d1f] active:bg-black/[0.04]"
                        }`}
                      >
                        <span
                          className={`w-[29px] h-[29px] rounded-[7px] text-white flex items-center justify-center shrink-0 ${iconBg}`}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="flex-1 text-[15px] truncate">{group.name}</span>
                        <span className="text-[12px] font-mono text-[#8e8e93] mr-0.5">
                          {group.children!.length}
                        </span>
                        <ChevronRightIcon
                          className={`size-4 text-[#c7c7cc] transition-transform duration-150 ${
                            isOpen ? "rotate-90 text-[#007aff]" : ""
                          }`}
                        />
                      </button>
                    )}

                    {isOpen && (
                      <div className="bg-[#f9f9fb] border-t border-black/[0.06] divide-y divide-black/[0.06]">
                        {group.children!.map((child) => {
                          const ChildIcon = child.icon;
                          const isChildActive =
                            child.href === "/dashboard"
                              ? pathname === child.href
                              : pathname.startsWith(child.href);

                          return (
                            <Link
                              key={child.href}
                              to={child.href}
                              onClick={() => setMobileOpen(false)}
                              className={`flex items-center gap-3 pl-14 pr-3.5 min-h-[42px] text-[14px] transition-colors ${
                                isChildActive
                                  ? "text-[#007aff] font-semibold bg-[#007aff]/[0.06]"
                                  : "text-[#3a3a3c] active:bg-black/[0.04]"
                              }`}
                            >
                              <ChildIcon
                                className={`size-4 shrink-0 ${
                                  isChildActive ? "text-[#007aff]" : "text-[#8e8e93]"
                                }`}
                              />
                              <span className="flex-1 truncate">{child.name}</span>
                              {isChildActive && (
                                <span className="w-2 h-2 rounded-full bg-[#007aff] shrink-0" />
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          )}
        </div>

        <div>
          <p className="text-[12px] font-normal uppercase tracking-[0.02em] text-[#6e6e73] px-3 mb-1.5">
            App & Account
          </p>
          <div className="apple-mobile-inset-list divide-y divide-black/[0.06]">
            <InstallPwaButton variant="appleLight" />
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-3 w-full px-3.5 min-h-[46px] text-[15px] font-medium text-[#ff3b30] active:bg-[#ff3b30]/[0.08] transition-colors cursor-pointer"
            >
              <span className="w-[29px] h-[29px] rounded-[7px] bg-[#ff3b30] text-white flex items-center justify-center shrink-0">
                <LogOutIcon className="size-4" />
              </span>
              <span>Log out</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="hidden md:block lg:hidden fixed top-4 left-4 z-40 p-2 bg-[#0f172a] text-white rounded-lg shadow-sm border border-white/10 cursor-pointer"
        aria-label="Open sidebar"
      >
        <MenuIcon size={20} />
      </button>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 max-md:bg-black/30 max-md:backdrop-blur-[2px] md:bg-slate-950/60 z-[60]"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Desktop Sidebar (>= 1024px) - Unchanged */}
      <aside className="hidden lg:flex flex-col h-full w-[260px] bg-[#0f172a] text-white shrink-0 border-r border-slate-800">
        {sidebarContent}
      </aside>

      {/* Tablet Drawer (768px - 1023px) - Unchanged */}
      <aside
        className={`hidden md:flex lg:hidden fixed inset-y-0 left-0 w-72 bg-[#0f172a] text-white z-[70] flex-col transform transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Apple-Style Light Inset-Grouped Sheet Drawer (< 768px) */}
      <aside
        className={`md:hidden fixed inset-y-0 left-0 w-[85vw] max-w-[330px] bg-[#f2f2f7] text-[#1d1d1f] z-[70] flex flex-col shadow-2xl transform transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        {mobileLightDrawerContent}
      </aside>
    </>
  );
};

export default memo(Sidebar);
