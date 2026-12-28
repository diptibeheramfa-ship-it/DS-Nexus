// Service Worker for DS-Nexus PWA
const CACHE_NAME = "ds-nexus-cache-v4";

const PRECACHE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/favicon.png",
  "/apple-touch-icon.png",
  "/notification-badge.png",
  "/pwa-192x192.png",
  "/pwa-512x512.png",
];

// Install event - Precache app shell and activate immediately
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(PRECACHE_ASSETS).catch((err) => {
          console.warn("Precache failed for some assets:", err);
        });
      })
      .then(() => self.skipWaiting())
  );
});

// Activate event - claim control immediately & purge older caches
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((cache) => cache !== CACHE_NAME)
            .map((cache) => caches.delete(cache))
        );
      })
      .then(() => self.clients.claim())
  );
});

// Fetch event - Network-first strategy with SPA navigation fallback
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // CRITICAL SAFEGUARD: Never cache API calls, non-GET requests, or authentication endpoints
  if (
    request.method !== "GET" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.includes("/auth/")
  ) {
    return; // Passes through directly to network
  }

  // 1. SPA Navigation Requests (e.g. /cbi/dashboard, /cbi/clients, /tasks, /chat)
  // Must always return the React Single Page App Shell (index.html)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put("/", copy).catch(() => {});
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          // If network is offline or fails, return cached index.html
          const cached = await caches.match(request);
          if (cached) return cached;
          const rootCached = await caches.match("/");
          if (rootCached) return rootCached;
          return caches.match("/index.html");
        })
    );
    return;
  }

  // 2. Static Assets (JS, CSS, Images, Fonts) - Network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (networkResponse.type === "basic" || networkResponse.type === "cors")
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseToCache).catch(() => {});
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        // Fallback for missing images
        if (request.destination === "image") {
          return caches.match("/favicon.png");
        }
        return new Response("Network offline and asset not cached", {
          status: 503,
          statusText: "Service Unavailable",
        });
      })
  );
});

const SW_AUTH_DB = "ds_nexus_sw_auth";
const SW_AUTH_STORE = "auth";
const SW_AUTH_KEY = "session";

const openSwAuthDb = () =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(SW_AUTH_DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SW_AUTH_STORE)) {
        db.createObjectStore(SW_AUTH_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
  });

const readSwAuth = async () => {
  try {
    const db = await openSwAuthDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(SW_AUTH_STORE, "readonly");
      const req = tx.objectStore(SW_AUTH_STORE).get(SW_AUTH_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
};

const writeSwAuth = async (token, apiBaseUrl) => {
  if (!token) return deleteSwAuth();
  try {
    const db = await openSwAuthDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SW_AUTH_STORE, "readwrite");
      tx.objectStore(SW_AUTH_STORE).put(
        { token, apiBaseUrl, updatedAt: Date.now() },
        SW_AUTH_KEY
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage quota or private mode issues
  }
};

const deleteSwAuth = async () => {
  try {
    const db = await openSwAuthDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(SW_AUTH_STORE, "readwrite");
      tx.objectStore(SW_AUTH_STORE).delete(SW_AUTH_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup failures
  }
};

const syncAppBadge = (count) => {
  try {
    if (!self.navigator) return;
    if (count > 0 && typeof self.navigator.setAppBadge === "function") {
      self.navigator.setAppBadge(count).catch(() => {});
    } else if (count <= 0 && typeof self.navigator.clearAppBadge === "function") {
      self.navigator.clearAppBadge().catch(() => {});
    }
  } catch {
    // App Badge API not supported on all browsers
  }
};

// Native Push & In-App Forced Notification Trigger (Android & Desktop PWA)
self.addEventListener("message", (event) => {
  if (!event.data) return;

  if (event.data.type === "SHOW_NOTIFICATION") {
    const { title, options } = event.data;
    const reqInteraction =
      options?.requireInteraction !== undefined ? Boolean(options.requireInteraction) : true;
    const defaultOptions = {
      icon: "/pwa-192x192.png",
      badge: "/notification-badge.png",
      vibrate: [200, 100, 200],
      tag: options?.tag || "ds-nexus-reminder",
      renotify: true,
      data: {
        url: options?.url || "/dashboard",
        reminderId: options?.reminderId || null,
        ...options?.data,
      },
      ...options,
      requireInteraction: reqInteraction,
      renotify: true,
    };
    self.registration.showNotification(title, defaultOptions);
  } else if (event.data.type === "CLOSE_NOTIFICATION") {
    const tag = event.data.tag;
    if (tag) {
      self.registration.getNotifications({ tag }).then((notifications) => {
        notifications.forEach((n) => n.close());
      });
    }
  } else if (event.data.type === "CLOSE_ALL_NOTIFICATIONS") {
    self.registration.getNotifications().then((notifications) => {
      notifications.forEach((n) => n.close());
    });
  } else if (event.data.type === "SAVE_SW_AUTH") {
    writeSwAuth(event.data.token, event.data.apiBaseUrl);
  } else if (event.data.type === "CLEAR_SW_AUTH") {
    deleteSwAuth();
  } else if (event.data.type === "SET_APP_BADGE") {
    syncAppBadge(Number(event.data.count || 0));
  }
});

// Background Push Notification Event (Android / iOS Home-Screen PWA / Desktop)
self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { title: "Task Reminder - DS Nexus", body: event.data.text() };
    }
  }

  if (data.type === "CHAT_MESSAGE") {
    const source = data.source || "DS Nexus • Team Chat";
    const unreadCount = Number(data.unreadCount || 1);
    const title = data.title || (unreadCount > 1 ? `${source} (${unreadCount} new)` : source);
    const fallbackBody = data.senderName
      ? `From ${data.senderName}${data.senderContext ? ` (${data.senderContext})` : ""}\n${
          data.messagePreview || "New message"
        }`
      : "New message in Team Chat";

    const chatOptions = {
      body: data.body || fallbackBody,
      icon: "/pwa-192x192.png",
      badge: "/notification-badge.png",
      vibrate: [160, 80, 160],
      tag: data.tag || "ds-nexus-team-chat",
      renotify: true,
      requireInteraction: false,
      timestamp: Number(data.timestamp) || Date.now(),
      actions: [
        {
          action: "reply",
          type: "text",
          title: "Reply",
          placeholder: "Reply in Team Chat...",
        },
        {
          action: "mark_read",
          title: "Mark as read",
        },
      ],
      data: {
        type: "CHAT_MESSAGE",
        url:
          data.url ||
          (data.messageId ? `/chat?msg=${encodeURIComponent(String(data.messageId))}` : "/chat"),
        messageId: data.messageId || null,
        senderId: data.senderId || null,
        senderName: data.senderName || null,
        senderContext: data.senderContext || null,
      },
    };

    syncAppBadge(unreadCount);
    event.waitUntil(self.registration.showNotification(title, chatOptions));
    return;
  }

  const title = data.title || "Task Reminder - DS Nexus";
  const options = {
    body: data.body || "You have an active operational reminder.",
    icon: "/pwa-192x192.png",
    badge: "/notification-badge.png",
    vibrate: [300, 100, 300, 100, 300],
    tag: data.id ? `task-${data.id}` : "admin-task-reminder",
    renotify: true,
    requireInteraction: true,
    data: {
      url: data.url || "/dashboard",
      reminderId: data.id || null,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

const openOrFocusChatWindow = async (targetUrl, messageId) => {
  const clientList = await clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of clientList) {
    if ("focus" in client) {
      client.postMessage({
        type: "OPEN_CHAT_MESSAGE",
        messageId: messageId || null,
        url: targetUrl,
      });
      if (!client.url || !client.url.includes("/chat")) {
        await client.navigate(targetUrl).catch(() => {});
      }
      return client.focus();
    }
  }
  if (clients.openWindow) {
    return clients.openWindow(targetUrl);
  }
};

// Native Android / iOS / Desktop notification click & quick-action handler
self.addEventListener("notificationclick", (event) => {
  const notifData = event.notification.data || {};
  event.notification.close();

  if (notifData.type === "CHAT_MESSAGE") {
    const targetUrl =
      notifData.url ||
      (notifData.messageId
        ? `/chat?msg=${encodeURIComponent(String(notifData.messageId))}`
        : "/chat");

    if (event.action === "mark_read") {
      event.waitUntil(
        (async () => {
          const auth = await readSwAuth();
          if (auth?.token && auth?.apiBaseUrl) {
            await fetch(`${auth.apiBaseUrl}/chat/read`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${auth.token}`,
              },
              body: JSON.stringify({}),
            }).catch(() => {});
          }
          syncAppBadge(0);
          const clientList = await clients.matchAll({ type: "window", includeUncontrolled: true });
          for (const client of clientList) {
            client.postMessage({ type: "CHAT_MARKED_READ" });
          }
        })()
      );
      return;
    }

    if (event.action === "reply") {
      const replyText = typeof event.reply === "string" ? event.reply.trim() : "";
      if (replyText) {
        event.waitUntil(
          (async () => {
            const auth = await readSwAuth();
            if (auth?.token && auth?.apiBaseUrl) {
              await fetch(`${auth.apiBaseUrl}/chat/send`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${auth.token}`,
                },
                body: JSON.stringify({
                  message: replyText,
                  replyTo: notifData.messageId
                    ? {
                        messageId: notifData.messageId,
                        senderId: notifData.senderId || "",
                        senderName: notifData.senderName || "Teammate",
                        message: "",
                      }
                    : null,
                }),
              }).catch(() => {});
              await fetch(`${auth.apiBaseUrl}/chat/read`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${auth.token}`,
                },
                body: JSON.stringify({}),
              }).catch(() => {});
            }
            syncAppBadge(0);
          })()
        );
        return;
      }
    }

    syncAppBadge(0);
    event.waitUntil(openOrFocusChatWindow(targetUrl, notifData.messageId));
    return;
  }

  const reminderId = notifData.reminderId;
  const targetUrl = reminderId
    ? `/dashboard?openReminder=${encodeURIComponent(reminderId)}`
    : notifData.url || "/dashboard";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          if (reminderId) {
            client.postMessage({
              type: "REMINDER_OPENED",
              reminderId,
            });
          }
          if (client.url && client.url.includes("/dashboard")) {
            return client.focus();
          }
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
