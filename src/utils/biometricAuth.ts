import api from "../api/axios";

export interface BiometricAllowCredential {
  credentialId: string;
  transports?: string[];
}

export interface BiometricDeviceInfo {
  credentialId: string;
  deviceLabel: string;
  createdAt?: string;
  lastUsedAt?: string;
}

export interface BiometricStatusResponse {
  success: boolean;
  supported: boolean;
  reason?: string;
  message?: string;
  rpId?: string;
  origin?: string;
  enrolledCount: number;
  registerChallenge?: string;
  authChallenge?: string;
  user?: {
    id: string;
    email: string;
    displayName: string;
  };
  allowCredentials?: BiometricAllowCredential[];
  devices?: BiometricDeviceInfo[];
}

export interface BiometricCapability {
  supported: boolean;
  reason?: "INSECURE_ORIGIN" | "UNSUPPORTED_BROWSER" | "NO_DEVICE_BIOMETRICS";
  message?: string;
}

const LOCAL_CRED_KEY = "ds_nexus_biometric_cred_id";

/**
 * Returns true when running inside an installed PWA standalone window (Android TWA/WebAPK or iOS Home Screen).
 */
export function isPwaStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const standaloneDisplay =
    typeof window.matchMedia === "function" &&
    (window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: minimal-ui)").matches);
  const iosStandalone = nav.standalone === true;
  const androidTwa =
    typeof document !== "undefined" && document.referrer.startsWith("android-app://");
  return Boolean(standaloneDisplay || iosStandalone || androidTwa);
}

/**
 * Returns true only on mobile phones / tablets (Android, iPhone, iPad), never on desktop OS browsers.
 */
export function isMobilePhoneDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isMobileUa = /Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isIpad =
    /iPad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isMobileUa || isIpad;
}

/**
 * Phone biometrics are required ONLY when punching in/out from the mobile PWA app (never from desktop).
 */
export function isMobilePwaApp(): boolean {
  return isPwaStandaloneMode() && isMobilePhoneDevice();
}

export function base64UrlToUint8Array(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((base64url.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const view = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    view[i] = binary.charCodeAt(i);
  }
  return view;
}

export function bufferToBase64Url(input: ArrayBuffer | ArrayBufferView): string {
  const view =
    input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  let binary = "";
  for (let i = 0; i < view.length; i += 1) {
    binary += String.fromCharCode(view[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function getSavedDeviceCredentialId(): string | null {
  try {
    return localStorage.getItem(LOCAL_CRED_KEY);
  } catch {
    return null;
  }
}

export function saveDeviceCredentialId(credentialId: string): void {
  try {
    localStorage.setItem(LOCAL_CRED_KEY, credentialId);
  } catch {
    // Ignore storage restriction
  }
}

export async function checkDeviceBiometricCapability(): Promise<BiometricCapability> {
  if (typeof window === "undefined") {
    return { supported: false, reason: "UNSUPPORTED_BROWSER", message: "Browser environment unavailable." };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: "INSECURE_ORIGIN",
      message: "Phone biometrics requires HTTPS (or localhost). Open DS-Nexus over HTTPS to punch in/out.",
    };
  }
  if (typeof window.PublicKeyCredential === "undefined" || !navigator.credentials) {
    return {
      supported: false,
      reason: "UNSUPPORTED_BROWSER",
      message: "This browser does not support device biometric authentication (WebAuthn).",
    };
  }

  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        supported: false,
        reason: "NO_DEVICE_BIOMETRICS",
        message: "Please enable Fingerprint, Face ID, or a Screen Lock in your phone settings to punch in/out.",
      };
    }
  } catch {
    // Some browsers allow platform auth even when capability query throws; proceed gracefully
  }

  return { supported: true };
}

export async function fetchBiometricStatus(): Promise<BiometricStatusResponse> {
  const { data } = await api.get<BiometricStatusResponse>("/attendance/biometric/status");
  return data;
}

/**
 * Triggers native phone biometrics (Fingerprint / Face ID / Screen Lock) to enroll this device
 * and immediately returns a single-use server-signed punch verification token.
 */
export async function enrollAndVerifyPhoneBiometrics(
  status: BiometricStatusResponse,
  action: "CLOCK_IN" | "CLOCK_OUT"
): Promise<{ biometricToken: string; credentialId: string; enrolledCount: number }> {
  if (!status.registerChallenge || !status.rpId || !status.user) {
    throw new Error(status.message || "Biometric enrollment is unavailable on this connection.");
  }

  const encoder = new TextEncoder();
  const userBytes = encoder.encode(status.user.id);
  const userIdBuffer = new ArrayBuffer(userBytes.length);
  new Uint8Array(userIdBuffer).set(userBytes);

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: base64UrlToUint8Array(status.registerChallenge),
      rp: {
        name: "DS Nexus",
        id: status.rpId,
      },
      user: {
        id: new Uint8Array(userIdBuffer),
        name: status.user.email,
        displayName: status.user.displayName || status.user.email,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 }, // ES256 (Android, iOS, macOS, Windows)
        { type: "public-key", alg: -257 }, // RS256 fallback
      ],
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "preferred",
        userVerification: "required",
      },
      timeout: 60000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error("Biometric setup was cancelled.");
  }

  const response = credential.response as AuthenticatorAttestationResponse & {
    getPublicKey?: () => ArrayBuffer | null;
    getPublicKeyAlgorithm?: () => number;
    getTransports?: () => string[];
  };

  const spkiBuf = typeof response.getPublicKey === "function" ? response.getPublicKey() : null;
  const publicKeyAlgorithm =
    typeof response.getPublicKeyAlgorithm === "function" ? response.getPublicKeyAlgorithm() : -7;
  const transports = typeof response.getTransports === "function" ? response.getTransports() : ["internal"];

  const { data } = await api.post<{
    success: boolean;
    biometricToken: string;
    credentialId: string;
    enrolledCount: number;
  }>("/attendance/biometric/register", {
    challenge: status.registerChallenge,
    credentialId: credential.id,
    attestationObject: bufferToBase64Url(response.attestationObject),
    clientDataJSON: bufferToBase64Url(response.clientDataJSON),
    publicKeySpki: spkiBuf ? bufferToBase64Url(spkiBuf) : undefined,
    publicKeyAlgorithm,
    transports,
    action,
  });

  saveDeviceCredentialId(data.credentialId || credential.id);
  return data;
}

/**
 * Triggers native phone biometrics (Fingerprint / Face ID / Screen Lock) against registered credentials
 * and returns a single-use punch verification token.
 */
export async function verifyPhoneBiometricsForPunch(
  status: BiometricStatusResponse,
  action: "CLOCK_IN" | "CLOCK_OUT"
): Promise<{ biometricToken: string }> {
  if (!status.authChallenge || !status.rpId || !status.allowCredentials?.length) {
    throw new Error("No registered phone biometric credential found.");
  }

  const savedCredId = getSavedDeviceCredentialId();
  const orderedCreds = [...status.allowCredentials].sort((a, b) => {
    if (a.credentialId === savedCredId) return -1;
    if (b.credentialId === savedCredId) return 1;
    return 0;
  });

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToUint8Array(status.authChallenge),
      rpId: status.rpId,
      allowCredentials: orderedCreds.map((c) => ({
        type: "public-key" as const,
        id: base64UrlToUint8Array(c.credentialId),
        transports: (c.transports?.length ? c.transports : ["internal"]) as AuthenticatorTransport[],
      })),
      userVerification: "required",
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error("Biometric verification was cancelled.");
  }

  const response = assertion.response as AuthenticatorAssertionResponse;
  saveDeviceCredentialId(assertion.id);

  const { data } = await api.post<{ success: boolean; biometricToken: string }>(
    "/attendance/biometric/verify",
    {
      challenge: status.authChallenge,
      credentialId: assertion.id,
      authenticatorData: bufferToBase64Url(response.authenticatorData),
      clientDataJSON: bufferToBase64Url(response.clientDataJSON),
      signature: bufferToBase64Url(response.signature),
      action,
    }
  );

  return data;
}
