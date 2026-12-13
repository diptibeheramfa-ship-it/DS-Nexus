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
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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

type NavGroup = {
  id: string;
  name: string;
  icon: LucideIcon;
  accent?: NavAccent;
  href?: string;
  children?: NavChild[];
};

const Sidebar = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isCbiRoute = pathname.startsWith("/cbi");
  const [fetchedName, setFetchedName] = useState("");
  const [fetchedCode, setFetchedCode] = useState("");
  const [openAtPath, setOpenAtPath] = useState<string | null>(null);
  const mobileOpen = openAtPath === pathname;
  const setMobileOpen = (open: boolean) => setOpenAtPath(open ? pathname : null);
  const [chatUnread, setChatUnread] = useState(0);
  const { user, logout, loading } = useAuth();

  // Periodic poll for unread chat messages to display unread badge on sidebar
  useEffect(() => {
    if (!user) return;
    const fetchChatUnread = () => {
      api.get("/chat/conversations")
        .then(({ data }) => {
          if (data?.success && typeof data.totalUnread === "number") {
            setChatUnread(data.totalUnread);
          }
        })
        .catch(() => {});
    };
    fetchChatUnread();
    const interval = setInterval(fetchChatUnread, 12000);
    return () => clearInterval(interval);
  }, [user, pathname]);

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
      if (
        g.children?.some((c) =>
          c.href === "/dashboard" ? pathname === c.href : pathname.startsWith(c.href)
        )
      ) {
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
              group.children?.some((child) =>
                child.href === "/dashboard"
                  ? pathname === child.href
                  : pathname.startsWith(child.href)
              )
            );
            const isOpen = Boolean(openMenus[group.id]);

            return (
              <div key={group.id} className="space-y-1">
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

  return (
    <>
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-40 p-2 bg-[#0f172a] text-white rounded-lg shadow-sm border border-white/10 cursor-pointer"
        aria-label="Open sidebar"
      >
        <MenuIcon size={20} />
      </button>

      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-slate-950/60 z-[60]"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className="hidden lg:flex flex-col h-full w-[260px] bg-[#0f172a] text-white shrink-0 border-r border-slate-800">
        {sidebarContent}
      </aside>

      <aside
        className={`lg:hidden fixed inset-y-0 left-0 w-72 bg-[#0f172a] text-white z-[70] flex flex-col transform transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        {sidebarContent}
      </aside>
    </>
  );
};

export default Sidebar;
