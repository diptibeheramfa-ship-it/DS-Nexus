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
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-lg px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      <div className="max-w-lg mx-auto flex items-center justify-around gap-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.id}
            to={item.href}
            className={`flex-1 flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-all cursor-pointer min-w-0 ${
              item.active
                ? "text-indigo-600 font-bold bg-indigo-50/80"
                : "text-slate-500 hover:text-slate-800 font-medium"
            }`}
          >
            <Icon className={`size-4.5 ${item.active ? "text-indigo-600 scale-105" : "text-slate-400"}`} />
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
