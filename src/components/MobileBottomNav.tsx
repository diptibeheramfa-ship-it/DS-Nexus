import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CalendarIcon,
  IndianRupee,
  KanbanSquare,
  LayoutGridIcon,
  MessageSquare,
} from "lucide-react";

interface MobileBottomNavProps {
  chatUnread?: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ chatUnread = 0 }) => {
  const { pathname } = useLocation();

  if (
    pathname.startsWith("/cbi") ||
    pathname.startsWith("/chat") ||
    pathname.startsWith("/discussions")
  ) {
    return null;
  }

  const tabs = [
    {
      id: "home",
      label: "Home",
      href: "/dashboard",
      icon: LayoutGridIcon,
      active: pathname === "/dashboard" || pathname === "/",
    },
    {
      id: "dojo",
      label: "Dojo",
      href: "/tasks",
      icon: KanbanSquare,
      active: pathname.startsWith("/tasks"),
    },
    {
      id: "attendance",
      label: "Attendance",
      href: "/attendance",
      icon: CalendarIcon,
      active: pathname.startsWith("/attendance"),
    },
    {
      id: "payslips",
      label: "Payslips",
      href: "/payslips",
      icon: IndianRupee,
      active: pathname.startsWith("/payslips"),
    },
    {
      id: "chat",
      label: "Chat",
      href: "/chat",
      icon: MessageSquare,
      active: pathname.startsWith("/chat"),
      badge: chatUnread > 0 ? chatUnread : 0,
    },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-black/[0.08] shadow-[0_-4px_20px_rgba(0,0,0,0.04)] px-2 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.id}
              to={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[46px] px-1 py-1 rounded-xl transition-transform duration-150 active:scale-95 min-w-0 ${
                tab.active
                  ? "text-[#007aff] bg-[#007aff]/[0.1] font-semibold"
                  : "text-[#8e8e93] font-medium"
              }`}
            >
              <div className="relative">
                <Icon
                  className={`size-[20px] ${
                    tab.active ? "text-[#007aff]" : "text-[#8e8e93]"
                  }`}
                  strokeWidth={tab.active ? 2.1 : 1.75}
                />
                {tab.badge ? (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#ff3b30] text-white text-[10px] font-semibold font-mono flex items-center justify-center ring-2 ring-white">
                    {tab.badge > 9 ? "9+" : tab.badge}
                  </span>
                ) : null}
              </div>
              <span className="text-[10px] mt-0.5 tracking-tight truncate w-full text-center">
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileBottomNav;
