import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  LayoutGridIcon,
  Building2,
  UserPlus,
  UserCheck,
  ScrollText,
  Briefcase,
} from "lucide-react";
import { useAuth } from "../../../context/useAuth";

export const CbiMobileBottomNav: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const pathname = location.pathname;
  const isAdmin = user?.role === "ADMIN";

  const isCbi = pathname.startsWith("/cbi");
  if (!isCbi) return null;

  const navItems = [
    {
      id: "overview",
      label: "Overview",
      href: "/cbi/dashboard",
      icon: LayoutGridIcon,
      active: pathname === "/cbi" || pathname === "/cbi/dashboard",
    },
    {
      id: "clients",
      label: "Clients",
      href: "/cbi/clients",
      icon: Building2,
      active: pathname.startsWith("/cbi/client"),
    },
    {
      id: "onboard",
      label: "Onboard",
      href: "/cbi/onboarding",
      icon: UserPlus,
      active: pathname.startsWith("/cbi/onboard"),
    },
    {
      id: "review",
      label: "Reviews",
      href: "/cbi/portfolio-review",
      icon: UserCheck,
      active:
        pathname.startsWith("/cbi/portfolio-review") ||
        pathname.startsWith("/cbi/profile-review") ||
        pathname.startsWith("/cbi/reviews"),
    },
    ...(isAdmin
      ? [
          {
            id: "logs",
            label: "Audit Logs",
            href: "/cbi/activity-logs",
            icon: ScrollText,
            active: pathname.startsWith("/cbi/activity-log"),
          },
        ]
      : [
          {
            id: "deals",
            label: "Deals",
            href: "/cbi/deals",
            icon: Briefcase,
            active: pathname.startsWith("/cbi/deals"),
          },
        ]),
  ];

  return (
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 max-md:bg-white max-md:border-black/[0.08] max-md:shadow-[0_-4px_20px_rgba(0,0,0,0.04)] md:bg-white/95 md:backdrop-blur-md border-t border-slate-200/90 md:shadow-lg px-2 py-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
      <div className="max-w-lg mx-auto flex items-center justify-around gap-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.id}
            to={item.href}
            aria-current={item.active ? "page" : undefined}
            className={`flex-1 flex flex-col items-center justify-center max-md:min-h-[46px] py-1 px-1.5 rounded-xl transition-all cursor-pointer min-w-0 max-md:active:scale-95 ${
              item.active
                ? "max-md:text-[#007aff] max-md:bg-[#007aff]/[0.1] max-md:font-semibold md:text-indigo-600 md:font-bold md:bg-indigo-50/80"
                : "max-md:text-[#8e8e93] md:text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <Icon className={`size-[20px] md:size-4.5 ${item.active ? "max-md:text-[#007aff] md:text-indigo-600 md:scale-105" : "max-md:text-[#8e8e93] md:text-slate-400"}`} />
            <span className="text-[10px] mt-0.5 tracking-tight truncate w-full text-center">
              {item.label}
            </span>
          </Link>
        );
      })}
      </div>
    </div>
  );
};

export default CbiMobileBottomNav;
