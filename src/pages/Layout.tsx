import { Suspense, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { BellRing, MenuIcon, X } from "lucide-react";
import Sidebar from "../components/Sidebar";
import { useAuth } from "../../context/useAuth";
import Loading from "../components/Loading";
import AdminNotificationBell from "../components/admin/AdminNotificationBell";
import CbiMobileBottomNav from "../components/cbi/CbiMobileBottomNav";
import MobileBottomNav from "../components/MobileBottomNav";
import { useChatNotifications } from "../hooks/useChatNotifications";
import { WhatsAppHeadsUpToast } from "../components/chat/WhatsAppHeadsUpToast";

const getMobileNavTitle = (pathname: string): string => {
  if (pathname.startsWith("/cbi/dtr/mf")) return "DTR • MF";
  if (pathname.startsWith("/cbi/dtr/psa")) return "DTR • P_S_A";
  if (pathname.startsWith("/cbi/dtr/ncd-fd")) return "DTR • NCD_FD";
  if (pathname.startsWith("/cbi/dtr/scss-rbi")) return "DTR • SCSS_RBI";
  if (pathname.startsWith("/cbi/dtr/postal")) return "DTR • Postal";
  if (pathname.startsWith("/cbi/dtr/las")) return "DTR • LAS";
  if (pathname.startsWith("/cbi/dtr/vehicle-insurance")) return "DTR • Vehicle Ins.";
  if (pathname.startsWith("/cbi/dtr/life-insurance")) return "DTR • Life Ins.";
  if (pathname.startsWith("/cbi/dtr/medical-insurance")) return "DTR • Medical Ins.";
  if (pathname.startsWith("/cbi/dtr")) return "DTR";
  if (pathname.startsWith("/cbi/clients")) return "Client Master";
  if (pathname.startsWith("/cbi/onboarding")) return "Client Onboard";
  if (pathname.startsWith("/cbi/portfolio-review") || pathname.startsWith("/cbi/profile-review")) return "Portfolio Review";
  if (pathname.startsWith("/cbi/deals")) return "Deals";
  if (pathname.startsWith("/cbi/invoices")) return "Invoices";
  if (pathname.startsWith("/cbi/authorization")) return "CBI Authorization";
  if (pathname.startsWith("/cbi/activity-logs")) return "CBI Activity Logs";
  if (pathname.startsWith("/cbi")) return "Executive Overview";
  if (pathname.startsWith("/tasks")) return "Dojo";
  if (pathname.startsWith("/chat") || pathname.startsWith("/discussions")) return "Team Chat";
  if (pathname.startsWith("/attendance")) return "Attendance";
  if (pathname.startsWith("/leave")) return "Leave";
  if (pathname.startsWith("/payslips")) return "Payslips";
  if (pathname.startsWith("/incentives")) return "Incentives";
  if (pathname.startsWith("/employees")) return "Employees";
  if (pathname.startsWith("/departments")) return "Departments";
  if (pathname.startsWith("/holidays")) return "Holidays";
  if (pathname.startsWith("/kpa")) return "Performance";
  if (pathname.startsWith("/feedback")) return "Feedback";
  if (pathname.startsWith("/authorization")) return "Authorization";
  if (pathname.startsWith("/activity-logs")) return "Activity Logs";
  if (pathname.startsWith("/settings")) return "Settings";
  return "DS Nexus";
};

const Layout = () => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [mobileOpenAtPath, setMobileOpenAtPath] = useState<string | null>(null);
  const [chatUnread, setChatUnread] = useState(0);

  const {
    headsUpMessage,
    totalUnread: liveChatUnread,
    isIosInstallRequired,
    showEnablePushPrompt,
    enableWhatsAppPush,
    dismissPromptBanner,
    dismissHeadsUp,
    openChatMessage,
  } = useChatNotifications({
    enabled: Boolean(user && !loading),
    onUnreadChange: setChatUnread,
  });

  const isCbi = location.pathname.startsWith("/cbi");

  useEffect(() => {
    if (!user || loading) return;
    const warmChunks = () => {
      const routes = isCbi
        ? [
            () => import("./cbi/CbiDashboard"),
            () => import("./cbi/CbiClients"),
            () => import("./cbi/CbiClientOnboard"),
            () => import("./cbi/CbiPortfolioReview"),
            () => import("./cbi/DtrHubPage"),
          ]
        : [
            () => import("./Dashboard"),
            () => import("./Attendance"),
            () => import("./TaskBoard"),
            () => import("./Chat"),
            () => import("./Leave"),
          ];
      routes.forEach((load) => {
        void load().catch(() => {});
      });
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const id = win.requestIdleCallback(warmChunks, { timeout: 2000 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmChunks, 800);
    return () => window.clearTimeout(timer);
  }, [user, loading, isCbi]);

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" />;

  const mobileDrawerOpen = mobileOpenAtPath === location.pathname;
  const setMobileDrawerOpen = (open: boolean) =>
    setMobileOpenAtPath(open ? location.pathname : null);

  const isChat = location.pathname.startsWith("/chat") || location.pathname.startsWith("/discussions");
  const mobileNavTitle = getMobileNavTitle(location.pathname);

  return (
    <div className="flex h-dvh bg-[#f2f2f7] md:bg-[#f6f7fb]">
      <Sidebar
        mobileOpen={mobileDrawerOpen}
        onMobileOpenChange={setMobileDrawerOpen}
        chatUnread={Math.max(chatUnread, liveChatUnread)}
        onChatUnreadChange={setChatUnread}
      />

      <main className={`flex-1 relative overflow-x-hidden lg:overflow-x-visible ${isChat ? "overflow-hidden flex flex-col" : "overflow-y-auto"}`}>
        {/* Mobile-Only Sticky Translucent Apple Navigation Bar (< 768px) */}
        <header className="md:hidden sticky top-0 z-30 apple-mobile-material border-b border-black/[0.08] px-3 h-[52px] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="min-w-[40px] h-10 px-2.5 rounded-full bg-black/[0.04] active:scale-95 text-[#007aff] inline-flex items-center gap-1 transition-transform cursor-pointer"
            aria-label="Open navigation menu"
          >
            <MenuIcon className="size-[18px]" strokeWidth={2} />
            <span className="text-[15px] font-medium">Menu</span>
          </button>

          <span className="text-[17px] font-semibold tracking-[-0.015em] text-[#1d1d1f] truncate text-center flex-1">
            {mobileNavTitle}
          </span>

          <div className="min-w-[40px] flex items-center justify-end">
            <AdminNotificationBell />
          </div>
        </header>

        {/* Tablet & Desktop Floating Top Controls (>= 768px) - Unchanged */}
        <div className="hidden md:flex fixed top-4 right-4 sm:top-5 sm:right-8 z-30 items-center gap-2">
          <AdminNotificationBell />
        </div>

        {/* One-tap WhatsApp-style Mobile/PWA Push Activation Bar */}
        {showEnablePushPrompt && (
          <div className="mx-3 mt-2 md:mx-6 md:max-w-xl bg-emerald-50 border border-emerald-200/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs shadow-2xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <BellRing className="w-3.5 h-3.5" />
              </span>
              <span className="text-emerald-950 font-medium truncate">
                {isIosInstallRequired
                  ? "Add to Home Screen (Share -> Add to Home Screen) for mobile chat push alerts"
                  : "Turn on WhatsApp-style mobile chat alerts (works when app is closed)"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!isIosInstallRequired && (
                <button
                  type="button"
                  onClick={() => {
                    void enableWhatsAppPush();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer transition-colors"
                >
                  Enable
                </button>
              )}
              <button
                type="button"
                onClick={dismissPromptBanner}
                aria-label="Dismiss notification setup prompt"
                className="p-1 rounded-md text-emerald-700/70 hover:text-emerald-950 hover:bg-emerald-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <WhatsAppHeadsUpToast
          message={headsUpMessage}
          totalUnread={Math.max(chatUnread, liveChatUnread)}
          onOpenChat={openChatMessage}
          onDismiss={dismissHeadsUp}
        />

        <div
          className={
            isChat
              ? "w-full h-full flex-1 flex flex-col min-h-0 px-2 pt-2 pb-2 md:px-3 md:pb-3 md:pt-14 lg:px-4"
              : `px-4 pt-4 pb-24 md:p-6 md:pt-6 lg:p-8 max-w-[1600px] mx-auto w-full ${isCbi ? "md:pb-24 lg:pb-8" : "md:pb-6 lg:pb-8"}`
          }
        >
          <Suspense
            fallback={
              <div className="py-12 flex items-center justify-center">
                <div className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-blue-600 animate-spin" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>

        {/* Native-feel Apple Mobile Bottom Tab Bars (< 768px) & Tablet CBI Dock */}
        <MobileBottomNav chatUnread={chatUnread} />
        <CbiMobileBottomNav />
      </main>
    </div>
  );
};

export default Layout;
