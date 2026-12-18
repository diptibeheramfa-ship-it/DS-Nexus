import api from "../api/axios";

const SW_AUTH_DB = "ds_nexus_sw_auth";
const SW_AUTH_STORE = "auth";
const SW_AUTH_KEY = "session";

const getApiBaseUrl = () =>
  (import.meta.env.VITE_BASE_URL || "http://localhost:4000").replace(/\/+$/, "") + "/api";

const openSwAuthDb = (): Promise<IDBDatabase> =>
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

export const saveSwAuth = async (token: string | null): Promise<void> => {
  const apiBaseUrl = getApiBaseUrl();
  if (!token) {
    await clearSwAuth();
    return;
  }

  try {
    const db = await openSwAuthDb();
    await new Promise<void>((resolve, reject) => {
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
    // Non-fatal if browser blocks IndexedDB (e.g. private browsing)
  }

  if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: "SAVE_SW_AUTH",
      token,
      apiBaseUrl,
    });
  }
};

export const clearSwAuth = async (): Promise<void> => {
  try {
    const db = await openSwAuthDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SW_AUTH_STORE, "readwrite");
      tx.objectStore(SW_AUTH_STORE).delete(SW_AUTH_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors on cleanup
  }

  if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({ type: "CLEAR_SW_AUTH" });
  }
};

export const isPushSupported = (): boolean =>
  typeof window !== "undefined" &&
  "Notification" in window &&
  "serviceWorker" in navigator &&
  "PushManager" in window;

export const isIosDevice = (): boolean => {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
};

export const isStandalonePwa = (): boolean => {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    Boolean(window.matchMedia?.("(display-mode: standalone)").matches) ||
    Boolean(nav.standalone)
  );
};

export const isIosSafariNotStandalone = (): boolean =>
  isIosDevice() && !isStandalonePwa();

const detectPlatform = (): string => {
  const standalone = isStandalonePwa();
  if (isIosDevice()) return standalone ? "ios-pwa" : "ios-web";
  if (/Android/i.test(navigator.userAgent)) return standalone ? "android-pwa" : "android-web";
  return standalone ? "desktop-pwa" : "desktop-web";
};

const urlBase64ToUint8Array = (base64String: string): Uint8Array<ArrayBuffer> => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

export const getExistingPushSubscription = async (): Promise<PushSubscription | null> => {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.ready;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
};

export interface PushSubscribeResult {
  subscribed: boolean;
  permission: NotificationPermission | "unsupported";
  reason?: string;
}

export const subscribeToWebPush = async ({
  requestPermission = false,
}: { requestPermission?: boolean } = {}): Promise<PushSubscribeResult> => {
  if (!isPushSupported()) {
    return { subscribed: false, permission: "unsupported", reason: "unsupported" };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === "denied") {
    return { subscribed: false, permission: "denied", reason: "blocked" };
  }

  if (permission === "default") {
    if (!requestPermission) {
      return { subscribed: false, permission: "default" };
    }
    permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { subscribed: false, permission, reason: "dismissed" };
    }
  }

  const token = localStorage.getItem("token");
  if (token) {
    await saveSwAuth(token);
  }

  try {
    const registration = await navigator.serviceWorker.ready;
    const { data } = await api.get<{ success: boolean; publicKey?: string }>(
      "/push/vapid-public-key"
    );
    if (!data?.success || !data.publicKey) {
      return { subscribed: false, permission, reason: "missing-vapid" };
    }

    let sub = await registration.pushManager.getSubscription();
    if (!sub) {
      sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(data.publicKey),
      });
    }

    await api.post("/push/subscribe", {
      subscription: sub.toJSON(),
      platform: detectPlatform(),
    });

    return { subscribed: true, permission: "granted" };
  } catch {
    return { subscribed: false, permission, reason: "subscribe-failed" };
  }
};

export const unsubscribeFromWebPush = async (): Promise<void> => {
  try {
    const sub = await getExistingPushSubscription();
    if (sub) {
      await api.post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
  } finally {
    await clearSwAuth();
  }
};

let sharedAudioCtx: AudioContext | null = null;

export const playWhatsAppMessageChime = () => {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 783.99, start: 0, duration: 0.11 }, // G5
      { freq: 1046.5, start: 0.085, duration: 0.18 }, // C6
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + note.start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.02);
    }
  } catch {
    // Ignore autoplay / audio context restrictions
  }
};
