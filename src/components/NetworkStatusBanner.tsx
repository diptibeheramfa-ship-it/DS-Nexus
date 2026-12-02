import { useState, useEffect, useCallback, useRef } from "react";
import { WifiOff, RefreshCw, CheckCircle2 } from "lucide-react";
import axios from "axios";

export default function NetworkStatusBanner() {
  const [isOffline, setIsOffline] = useState(false);
  const [message, setMessage] = useState("Cannot reach DS Nexus server. Reconnecting...");
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [justReconnected, setJustReconnected] = useState(false);
  const wasOfflineRef = useRef(false);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkHealth = useCallback(async () => {
    try {
      setIsReconnecting(true);
      const baseURL = (import.meta.env.VITE_BASE_URL || "http://localhost:4000") + "/api";
      const res = await axios.get(`${baseURL}/healthz`, { timeout: 5000 });
      if (res.status === 200) {
        if (wasOfflineRef.current) {
          wasOfflineRef.current = false;
          setIsOffline(false);
          setJustReconnected(true);
          setTimeout(() => setJustReconnected(false), 2500);
        }
      }
    } catch {
      // Still offline
    } finally {
      setIsReconnecting(false);
    }
  }, []);

  useEffect(() => {
    const handleOffline = (e: Event) => {
      wasOfflineRef.current = true;
      setIsOffline(true);
      const detail = (e as CustomEvent<{ message?: string }>).detail;
      if (detail?.message) {
        setMessage(detail.message);
      }
    };

    const handleOnline = () => {
      // ONLY trigger if the system was actually offline before!
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setIsOffline(false);
        setJustReconnected(true);
        setTimeout(() => setJustReconnected(false), 2500);
      }
    };

    window.addEventListener("ds-nexus:network-offline", handleOffline);
    window.addEventListener("ds-nexus:network-online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("ds-nexus:network-offline", handleOffline);
      window.removeEventListener("ds-nexus:network-online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Poll healthz every 6s while offline
  useEffect(() => {
    if (isOffline) {
      pollTimerRef.current = setInterval(() => {
        checkHealth();
      }, 6000);
    } else if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [isOffline, checkHealth]);

  if (!isOffline && !justReconnected) {
    return null;
  }

  if (justReconnected) {
    return (
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] animate-in fade-in slide-in-from-top-2 duration-200">
        <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-lg">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>Connection restored</span>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[9999] animate-in fade-in slide-in-from-top-2 duration-200 max-w-md w-[92%] sm:w-auto">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-500/95 text-slate-950 backdrop-blur-sm text-xs font-semibold shadow-xl border border-amber-600/20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative flex items-center justify-center">
            <WifiOff className="size-4 shrink-0 text-slate-950" />
            <span className="absolute -top-0.5 -right-0.5 size-2 bg-rose-600 rounded-full animate-ping" />
          </div>
          <span className="truncate">{message}</span>
        </div>
        <button
          type="button"
          onClick={() => checkHealth()}
          disabled={isReconnecting}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 text-white hover:bg-slate-800 transition-colors text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`size-3 ${isReconnecting ? "animate-spin" : ""}`} />
          <span>{isReconnecting ? "Checking..." : "Retry"}</span>
        </button>
      </div>
    </div>
  );
}
