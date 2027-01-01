import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../api/axios";
import {
  isPushSupported,
  isIosSafariNotStandalone,
  getExistingPushSubscription,
  subscribeToWebPush,
  playWhatsAppMessageChime,
  saveSwAuth,
} from "../utils/webPushClient";
import type { ChatNotificationPreviewItem } from "../components/chat/WhatsAppHeadsUpToast";

interface ConversationsResponse {
  success: boolean;
  totalUnread: number;
  latestUnread?: ChatNotificationPreviewItem | null;
  unreadMessages?: ChatNotificationPreviewItem[];
  latestDeleted?: ChatNotificationPreviewItem | null;
}

interface UseChatNotificationsOptions {
  enabled: boolean;
  onUnreadChange?: (count: number) => void;
}

export function useChatNotifications({
  enabled,
  onUnreadChange,
}: UseChatNotificationsOptions) {
  const location = useLocation();
  const navigate = useNavigate();

  const [headsUpMessage, setHeadsUpMessage] =
    useState<ChatNotificationPreviewItem | null>(null);
  const [totalUnread, setTotalUnread] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(() =>
    isPushSupported() ? Notification.permission : "unsupported"
  );
  const [isPushSubscribed, setIsPushSubscribed] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("ds_chat_push_prompt_dismissed") === "1";
    } catch {
      return false;
    }
  });

  const lastNotifiedMessageIdRef = useRef<string | null>(null);
  const lastNotifiedDeleteKeyRef = useRef<string | null>(null);
  const initializedRef = useRef(false);
  const dismissTimerRef = useRef<number | null>(null);
  const isOnChatPage = location.pathname === "/chat";

  const clearToastTimer = () => {
    if (dismissTimerRef.current) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  };

  const dismissHeadsUp = useCallback(() => {
    clearToastTimer();
    setHeadsUpMessage(null);
  }, []);

  const syncBadgeToSw = useCallback((count: number) => {
    if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: "SET_APP_BADGE",
        count,
      });
    }
    const navWithBadge = navigator as Navigator & {
      setAppBadge?: (c: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0) {
      navWithBadge.setAppBadge?.(count).catch(() => {});
    } else {
      navWithBadge.clearAppBadge?.().catch(() => {});
    }
  }, []);

  // Auto-sync Web Push subscription on mount if Notification.permission is already granted
  useEffect(() => {
    if (!enabled) return;

    const token = localStorage.getItem("token");
    if (token) {
      saveSwAuth(token).catch(() => {});
    }

    if (!isPushSupported()) {
      return;
    }

    if (Notification.permission === "granted") {
      subscribeToWebPush({ requestPermission: false })
        .then((res) => {
          setPermission(res.permission);
          setIsPushSubscribed(res.subscribed);
        })
        .catch(() => {});
    } else {
      getExistingPushSubscription()
        .then((sub) => {
          setPermission(Notification.permission);
          setIsPushSubscribed(Boolean(sub));
        })
        .catch(() => {});
    }
  }, [enabled]);

  // Stop any pending auto-dismiss timer when entering /chat
  useEffect(() => {
    if (isOnChatPage) {
      clearToastTimer();
    }
  }, [isOnChatPage]);

  const showFallbackSystemNotification = useCallback(
    async (msg: ChatNotificationPreviewItem, unread: number) => {
      if (!isPushSupported() || Notification.permission !== "granted") return;
      try {
        const reg = await navigator.serviceWorker.ready;
        const targetUrl = `/chat?msg=${encodeURIComponent(msg.id)}`;
        const title =
          unread > 1
            ? `${msg.sourceContext || "DS Nexus • Team Chat"} (${unread} new)`
            : msg.sourceContext || "DS Nexus • Team Chat";
        const body = `From ${msg.senderName}${
          msg.senderContext ? ` (${msg.senderContext})` : ""
        }\n${msg.preview}`;

        if (navigator.serviceWorker.controller) {
          navigator.serviceWorker.controller.postMessage({
            type: "SHOW_NOTIFICATION",
            title,
            options: {
              body,
              icon: "/pwa-192x192.png",
              badge: "/notification-badge.png",
              tag: "ds-nexus-team-chat",
              requireInteraction: false,
              vibrate: [160, 80, 160],
              data: {
                type: "CHAT_MESSAGE",
                url: targetUrl,
                messageId: msg.id,
                senderId: msg.senderId,
                senderName: msg.senderName,
                senderContext: msg.senderContext,
              },
            },
          });
        } else {
          await reg.showNotification(title, {
            body,
            icon: "/pwa-192x192.png",
            badge: "/notification-badge.png",
            tag: "ds-nexus-team-chat",
            data: {
              type: "CHAT_MESSAGE",
              url: targetUrl,
              messageId: msg.id,
            },
          });
        }
      } catch {
        // Ignore OS notification errors
      }
    },
    []
  );

  const pollUnreadMessages = useCallback(async () => {
    if (!enabled) return;
    try {
      const { data } = await api.get<ConversationsResponse>("/chat/conversations");
      if (!data?.success) return;

      const count = Number(data.totalUnread || 0);
      setTotalUnread(count);
      onUnreadChange?.(count);
      syncBadgeToSw(count);
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("DS_CHAT_UNREAD_SYNC", { detail: count }));
      }

      const latest = data.latestUnread || null;
      const latestDeleted = data.latestDeleted || null;
      const deleteKey = latestDeleted
        ? `${latestDeleted.id}:${latestDeleted.createdAt}`
        : null;

      // On first poll after opening the app, record current latest unread & delete without chiming on stale backlog
      if (!initializedRef.current) {
        initializedRef.current = true;
        if (latest) lastNotifiedMessageIdRef.current = latest.id;
        if (deleteKey) lastNotifiedDeleteKeyRef.current = deleteKey;
        return;
      }

      if (latest && latest.id !== lastNotifiedMessageIdRef.current) {
        lastNotifiedMessageIdRef.current = latest.id;

        // If the user is already inside Team Chat while tab is visible, Chat.tsx handles live view
        if (isOnChatPage && !document.hidden) {
          return;
        }

        if (!document.hidden) {
          playWhatsAppMessageChime();
          setHeadsUpMessage(latest);
          clearToastTimer();
          dismissTimerRef.current = window.setTimeout(() => {
            setHeadsUpMessage(null);
          }, 7000);
        } else if (!isPushSubscribed) {
          // Fallback OS notification if tab is backgrounded and Web Push isn't subscribed yet
          showFallbackSystemNotification(latest, count);
        }
        return;
      }

      if (latestDeleted && deleteKey && deleteKey !== lastNotifiedDeleteKeyRef.current) {
        lastNotifiedDeleteKeyRef.current = deleteKey;

        if (isOnChatPage && !document.hidden) {
          return;
        }

        if (!document.hidden) {
          playWhatsAppMessageChime();
          setHeadsUpMessage(latestDeleted);
          clearToastTimer();
          dismissTimerRef.current = window.setTimeout(() => {
            setHeadsUpMessage(null);
          }, 7000);
        } else if (!isPushSubscribed) {
          showFallbackSystemNotification(latestDeleted, Math.max(1, count));
        }
      }
    } catch {
      // Quietly ignore transient network drops while polling
    }
  }, [
    enabled,
    isOnChatPage,
    isPushSubscribed,
    onUnreadChange,
    showFallbackSystemNotification,
    syncBadgeToSw,
  ]);

  useEffect(() => {
    if (!enabled) return;

    const initialTimer = window.setTimeout(() => {
      void pollUnreadMessages();
    }, 0);
    const interval = window.setInterval(() => {
      if (!document.hidden) {
        void pollUnreadMessages();
      }
    }, 8000);

    const handleVisibility = () => {
      if (!document.hidden) {
        void pollUnreadMessages();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
      clearToastTimer();
    };
  }, [enabled, pollUnreadMessages]);

  // Listen for Service Worker click / mark-read events
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    const handleSwMessage = (event: MessageEvent) => {
      if (!event.data) return;
      if (event.data.type === "OPEN_CHAT_MESSAGE") {
        const msgId = event.data.messageId;
        dismissHeadsUp();
        navigate(msgId ? `/chat?msg=${encodeURIComponent(String(msgId))}` : "/chat");
      } else if (event.data.type === "CHAT_MARKED_READ") {
        setTotalUnread(0);
        onUnreadChange?.(0);
        dismissHeadsUp();
      }
    };

    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleSwMessage);
  }, [dismissHeadsUp, navigate, onUnreadChange]);

  const enableWhatsAppPush = useCallback(async () => {
    const res = await subscribeToWebPush({ requestPermission: true });
    setPermission(res.permission);
    setIsPushSubscribed(res.subscribed);
    if (res.subscribed) {
      setBannerDismissed(true);
      try {
        localStorage.removeItem("ds_chat_push_prompt_dismissed");
      } catch {
        // Ignore storage error
      }
    }
    return res;
  }, []);

  const dismissPromptBanner = useCallback(() => {
    setBannerDismissed(true);
    try {
      localStorage.setItem("ds_chat_push_prompt_dismissed", "1");
    } catch {
      // Ignore storage error
    }
  }, []);

  const openChatMessage = useCallback(
    (messageId: string) => {
      dismissHeadsUp();
      navigate(`/chat?msg=${encodeURIComponent(messageId)}`);
    },
    [dismissHeadsUp, navigate]
  );

  const showEnablePushPrompt =
    enabled &&
    !bannerDismissed &&
    ((isPushSupported() && permission === "default") || isIosSafariNotStandalone());

  return {
    headsUpMessage: isOnChatPage ? null : headsUpMessage,
    totalUnread,
    permission,
    isPushSubscribed,
    isIosInstallRequired: isIosSafariNotStandalone(),
    showEnablePushPrompt,
    enableWhatsAppPush,
    dismissPromptBanner,
    dismissHeadsUp,
    openChatMessage,
  };
}
