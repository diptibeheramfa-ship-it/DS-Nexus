// Service Worker for DS-Nexus PWA
const CACHE_NAME = "ds-nexus-cache-v2";

const PRECACHE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/favicon.png",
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

// Native Push & In-App Forced Notification Trigger (Android & Desktop PWA)
self.addEventListener("message", (event) => {
  if (!event.data) return;

  if (event.data.type === "SHOW_NOTIFICATION") {
    const { title, options } = event.data;
    const defaultOptions = {
      icon: "/pwa-192x192.png",
      badge: "/favicon.png",
      vibrate: [300, 100, 300, 100, 300],
      tag: options?.tag || "ds-nexus-reminder",
      renotify: true,
      requireInteraction: true,
      data: {
        url: options?.url || "/dashboard",
        reminderId: options?.reminderId || null,
      },
      ...options,
      requireInteraction: true,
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
  }
});

// Background Push Notification Event
self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: "Task Reminder - DS Nexus", body: event.data.text() };
    }
  }

  const title = data.title || "Task Reminder - DS Nexus";
  const options = {
    body: data.body || "You have an active operational reminder.",
    icon: "/pwa-192x192.png",
    badge: "/favicon.png",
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

// Native Android / Desktop notification click handler
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const reminderId = event.notification.data?.reminderId;
  const targetUrl = reminderId
    ? `/dashboard?openReminder=${encodeURIComponent(reminderId)}`
    : event.notification.data?.url || "/dashboard";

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
