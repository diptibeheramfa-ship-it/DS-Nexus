import { useState, useEffect, useRef, useCallback } from "react";
import {
  Loader2,
  LogIn,
  LogOut,
  Clock,
  Fingerprint,
  AlertTriangle,
  ShieldAlert,
  MapPin,
  Navigation,
  AlertCircle,
  RefreshCw,
  CalendarDays,
  Smartphone,
} from "lucide-react";
import api from "../../api/axios";
import toast from "react-hot-toast";
import { formatShortVerdict } from "../../utils/attendanceFormatters";
import {
  type BiometricStatusResponse,
  checkDeviceBiometricCapability,
  enrollAndVerifyPhoneBiometrics,
  fetchBiometricStatus,
  isMobilePwaApp,
  verifyPhoneBiometricsForPunch,
} from "../../utils/biometricAuth";

interface PunchItem {
  type: "IN" | "OUT";
  time: string | Date;
}

export interface LateAllowanceInfo {
  used: number;
  max: number;
  remaining: number;
  monthName?: string;
}

export interface TodayRecord {
  _id?: string;
  checkIn?: string | Date;
  checkOut?: string | Date | null;
  currentStatus?: "IN" | "OUT";
  punches?: PunchItem[];
  status?: "PRESENT" | "LATE" | "ABSENT";
  isLateBuffer?: boolean;
  lateCountThisMonth?: number;
  verdict?: string | null;
  requiresCorrection?: boolean;
  workingHours?: number | null;
  dayType?: string | null;
}

interface CheckInButtonProps {
  todayRecord?: TodayRecord | null;
  lateAllowance?: LateAllowanceInfo | null;
  isLocationExempt?: boolean;
  geofence?: {
    latitude: number;
    longitude: number;
    allowedRadius: number;
  };
  onAction: () => void;
  onOpenCorrection?: (date?: string) => void;
  onOpenLeave?: (date?: string) => void;
}

const DEFAULT_GEOFENCE = {
  latitude: 22.257667,
  longitude: 84.885863,
  allowedRadius: 200,
};

const LiveClockText = ({ mode }: { mode: "time" | "date" | "seconds" }) => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const intervalMs = mode === "seconds" ? 1000 : 15000;
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [mode]);

  if (mode === "date") {
    return (
      <>
        {now.toLocaleDateString("en-US", {
          weekday: "long",
          month: "short",
          day: "numeric",
          year: "numeric",
        })}
      </>
    );
  }
  if (mode === "seconds") {
    return (
      <>
        {now.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })}
      </>
    );
  }
  return (
    <>
      {now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })}
    </>
  );
};

const CheckInButton = ({
  todayRecord,
  lateAllowance,
  isLocationExempt = false,
  geofence = DEFAULT_GEOFENCE,
  onAction,
  onOpenLeave
}: CheckInButtonProps) => {
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Location geofencing state
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showOutOfRangeModal, setShowOutOfRangeModal] = useState(false);
  const [outOfRangeData, setOutOfRangeData] = useState<{ distance: number; allowedRadius: number } | null>(null);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationErrorMsg, setLocationErrorMsg] = useState<string | null>(null);

  // Phone biometrics (WebAuthn) state — active strictly on Mobile PWA (not desktop)
  const isMobilePwa = isMobilePwaApp();
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatusResponse | null>(null);
  const biometricStatusRef = useRef<BiometricStatusResponse | null>(null);
  const [verifyingBiometric, setVerifyingBiometric] = useState(false);
  const pendingBiometricTokenRef = useRef<{
    token: string;
    action: "CLOCK_IN" | "CLOCK_OUT";
    expiresAt: number;
  } | null>(null);
  const [biometricModal, setBiometricModal] = useState<{
    action: "CLOCK_IN" | "CLOCK_OUT";
    title: string;
    message: string;
    canLinkDevice: boolean;
    canRetry: boolean;
  } | null>(null);

  const refreshBiometricStatus = useCallback(async (): Promise<BiometricStatusResponse | null> => {
    try {
      const data = await fetchBiometricStatus();
      biometricStatusRef.current = data;
      setBiometricStatus(data);
      return data;
    } catch {
      return biometricStatusRef.current;
    }
  }, []);

  // Pre-warm WebAuthn challenges every 4 minutes
  useEffect(() => {
    if (!isMobilePwa) return;
    let active = true;
    const syncStatus = async () => {
      try {
        const data = await fetchBiometricStatus();
        if (!active) return;
        biometricStatusRef.current = data;
        setBiometricStatus(data);
      } catch {
        // Ignore transient network failures on background pre-warm
      }
    };

    void syncStatus();
    const refreshTimer = setInterval(() => {
      void syncStatus();
    }, 4 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(refreshTimer);
    };
  }, [isMobilePwa]);

  // Determine current status:
  // "IN" = actively working
  // "OUT" = currently punched out (on break or ended previous session)
  // "NOT_STARTED" = hasn't clocked in yet today
  const currentStatus: "IN" | "OUT" | "NOT_STARTED" = todayRecord?.currentStatus
    ? todayRecord.currentStatus
    : todayRecord?.checkIn && !todayRecord?.checkOut
      ? "IN"
      : todayRecord?.checkIn && todayRecord?.checkOut
        ? "OUT"
        : "NOT_STARTED";

  const isClockedIn = currentStatus === "IN";
  const hasPunchedToday = !!todayRecord?.checkIn;
  const isCurrentTimeAfterShift = new Date().getHours() >= 18;
  const isAbsentToday = (todayRecord?.status === "ABSENT" || todayRecord?.requiresCorrection) && (hasPunchedToday || isCurrentTimeAfterShift);

  // Punch count
  const punchesCount = todayRecord?.punches?.length ?? (todayRecord?.checkOut ? 2 : todayRecord?.checkIn ? 1 : 0);

  const formatTime = (dateInput?: string | Date | null) => {
    if (!dateInput) return "—";
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatWorkingHours = (hours?: number | null) => {
    if (hours == null || hours < 0 || hours > 24) return "—";
    const hrs = Math.floor(hours);
    const mins = Math.round((hours - hrs) * 60);
    if (hrs === 0 && mins === 0) return "0 hrs";
    if (hrs === 0) return `${mins}m`;
    if (mins === 0) return `${hrs}h`;
    return `${hrs}h ${mins}m`;
  };

  const getDeviceCoordinates = (): Promise<{ latitude: number; longitude: number; accuracy: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        return reject(new Error("Geolocation is not supported by your browser or device."));
      }

      let bestPos: GeolocationPosition | null = null;
      let watchId: number | null = null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let isSettled = false;

      const formatGeoError = (err: GeolocationPositionError) => {
        if (err.code === err.PERMISSION_DENIED) {
          return "Location permission was denied. Please allow location access in your browser to verify office presence.";
        }
        if (err.code === err.POSITION_UNAVAILABLE) {
          return "GPS location is currently unavailable. Please turn on device location/GPS and try again.";
        }
        if (err.code === err.TIMEOUT) {
          return "Location request timed out. Please ensure device GPS is turned on and try again.";
        }
        return err.message || "Location access failed.";
      };

      const clearMonitors = () => {
        if (watchId !== null) {
          navigator.geolocation.clearWatch(watchId);
          watchId = null;
        }
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
      };

      const finish = (pos: GeolocationPosition | null, err?: Error) => {
        if (isSettled) return;
        isSettled = true;
        clearMonitors();

        if (pos) {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          });
        } else {
          reject(err || new Error("Location access failed. Please ensure GPS is enabled."));
        }
      };

      // Fall back to standard/Wi-Fi location when high-accuracy satellite GNSS times out indoors
      const tryNetworkFallback = () => {
        clearMonitors();
        navigator.geolocation.getCurrentPosition(
          (p) => finish(p),
          (e) => finish(bestPos, bestPos ? undefined : new Error(formatGeoError(e))),
          { enableHighAccuracy: false, timeout: 6000, maximumAge: 30000 }
        );
      };

      try {
        watchId = navigator.geolocation.watchPosition(
          (pos) => {
            if (!bestPos || pos.coords.accuracy < bestPos.coords.accuracy) {
              bestPos = pos;
            }
            // Resolve quickly once GNSS/Wi-Fi fix is reasonably sharp
            if (pos.coords.accuracy <= 40) {
              finish(pos);
            }
          },
          (err) => {
            if (bestPos) {
              finish(bestPos);
            } else if (err.code === err.PERMISSION_DENIED) {
              finish(null, new Error(formatGeoError(err)));
            } else {
              tryNetworkFallback();
            }
          },
          {
            enableHighAccuracy: true,
            timeout: 6000,
            maximumAge: 15000,
          }
        );

        timer = setTimeout(() => {
          if (bestPos) {
            finish(bestPos);
          } else {
            tryNetworkFallback();
          }
        }, 4500);
      } catch {
        tryNetworkFallback();
      }
    });
  };

  const obtainBiometricPunchToken = async (
    action: "CLOCK_IN" | "CLOCK_OUT",
    options?: { forceEnroll?: boolean }
  ): Promise<string | null> => {
    if (typeof window === "undefined" || !window.isSecureContext || typeof window.PublicKeyCredential === "undefined") {
      const cap = await checkDeviceBiometricCapability();
      setBiometricModal({
        action,
        title: "Phone Biometrics Unavailable",
        message: cap.message || "Phone biometrics requires an HTTPS connection and supported mobile browser.",
        canLinkDevice: false,
        canRetry: true,
      });
      return null;
    }

    let status = biometricStatusRef.current;
    if (!status) {
      status = await refreshBiometricStatus();
    }

    if (!status) {
      toast.error("Unable to reach server for biometric verification.");
      return null;
    }

    if (!status.supported) {
      setBiometricModal({
        action,
        title: "HTTPS Required for Phone Biometrics",
        message: status.message || "Phone biometrics requires HTTPS or localhost.",
        canLinkDevice: false,
        canRetry: true,
      });
      return null;
    }

    const shouldEnroll = Boolean(options?.forceEnroll) || status.enrolledCount === 0;
    setVerifyingBiometric(true);

    try {
      if (shouldEnroll) {
        const regResult = await enrollAndVerifyPhoneBiometrics(status, action);
        void refreshBiometricStatus();
        return regResult.biometricToken;
      }

      const verifyResult = await verifyPhoneBiometricsForPunch(status, action);
      void refreshBiometricStatus();
      return verifyResult.biometricToken;
    } catch (err: unknown) {
      const errName = (err as { name?: string })?.name || "";
      const apiErrData = (err as { response?: { data?: { code?: string; error?: string } } })?.response?.data;
      const cap = await checkDeviceBiometricCapability();

      if (!cap.supported) {
        setBiometricModal({
          action,
          title: "Screen Lock / Biometrics Required",
          message: cap.message || "Please enable Fingerprint, Face ID, or Screen Lock on your phone.",
          canLinkDevice: false,
          canRetry: true,
        });
        return null;
      }

      if (apiErrData?.code === "CHALLENGE_EXPIRED") {
        await refreshBiometricStatus();
        setBiometricModal({
          action,
          title: "Biometric Session Refreshed",
          message: "Your biometric verification session expired. Tap below to scan your biometrics.",
          canLinkDevice: status.enrolledCount > 0,
          canRetry: true,
        });
        return null;
      }

      if (apiErrData?.code === "CREDENTIAL_NOT_FOUND") {
        setBiometricModal({
          action,
          title: "Link This Phone's Biometrics",
          message: "This phone is not yet linked to your account. Tap below to verify with your phone biometrics and link it.",
          canLinkDevice: true,
          canRetry: false,
        });
        return null;
      }

      const cancelledOrNoLocalKey = errName === "NotAllowedError" || errName === "InvalidStateError";
      const errMsg =
        apiErrData?.error ||
        (cancelledOrNoLocalKey
          ? status.enrolledCount > 0
            ? "Biometric verification was cancelled or no passkey was found on this phone. Retry or link this phone's biometrics below."
            : "Biometric verification was cancelled. Please approve the Fingerprint / Face ID / Screen Lock prompt to continue."
          : err instanceof Error
            ? err.message
            : "Phone biometric verification failed.");

      setBiometricModal({
        action,
        title: "Phone Biometric Verification Required",
        message: errMsg,
        canLinkDevice: status.enrolledCount > 0,
        canRetry: true,
      });
      return null;
    } finally {
      setVerifyingBiometric(false);
    }
  };

  const performAttendance = async (
    action: "CLOCK_IN" | "CLOCK_OUT",
    options?: { reuseBiometricOnGeoRetry?: boolean; forceEnroll?: boolean }
  ) => {
    if (loading || cooldown || detectingLocation || verifyingBiometric) return;

    let biometricToken: string | undefined;
    if (isMobilePwa) {
      const cachedToken = pendingBiometricTokenRef.current;
      if (
        options?.reuseBiometricOnGeoRetry &&
        cachedToken &&
        cachedToken.action === action &&
        cachedToken.expiresAt > Date.now()
      ) {
        biometricToken = cachedToken.token;
      } else {
        pendingBiometricTokenRef.current = null;
        const obtained = await obtainBiometricPunchToken(action, { forceEnroll: options?.forceEnroll });
        if (!obtained) {
          return;
        }
        biometricToken = obtained;
        pendingBiometricTokenRef.current = {
          token: obtained,
          action,
          expiresAt: Date.now() + 2.5 * 60 * 1000,
        };
      }
    }

    const payload: {
      action: "CLOCK_IN" | "CLOCK_OUT";
      attendanceId?: string;
      latitude?: number;
      longitude?: number;
      accuracy?: number;
      biometricToken?: string;
      isPwa: boolean;
    } = {
      action,
      isPwa: isMobilePwa,
      ...(biometricToken ? { biometricToken } : {}),
    };
    if (todayRecord?._id) {
      payload.attendanceId = todayRecord._id;
    }

    // Enforce GPS location capture for CLOCK_IN (unless employee is location-exempt)
    if (action === "CLOCK_IN" && !isLocationExempt) {
      setDetectingLocation(true);
      setLocationErrorMsg(null);
      try {
        const coords = await getDeviceCoordinates();
        payload.latitude = coords.latitude;
        payload.longitude = coords.longitude;
        payload.accuracy = coords.accuracy;
      } catch (locErr: unknown) {
        setDetectingLocation(false);
        setLocationErrorMsg(locErr instanceof Error ? locErr.message : "Location access is needed to clock in.");
        setShowLocationModal(true);
        return;
      } finally {
        setDetectingLocation(false);
      }
    } else {
      // Optional GPS capture for CLOCK_OUT or location-exempt employee (silently captures if available)
      try {
        const coords = await getDeviceCoordinates();
        payload.latitude = coords.latitude;
        payload.longitude = coords.longitude;
        payload.accuracy = coords.accuracy;
      } catch {
        // Silently allow punch if GPS unavailable or denied
      }
    }

    setLoading(true);
    try {
      const res = await api.post("/attendance", payload);
      pendingBiometricTokenRef.current = null;
      const message = res.data?.message || (action === "CLOCK_OUT" ? "Clocked out successfully!" : "Clocked in successfully!");
      toast.success(message);
      setShowConfirmModal(false);
      setShowLocationModal(false);
      setShowOutOfRangeModal(false);
      setBiometricModal(null);
      await onAction();
      setCooldown(true);
      setTimeout(() => setCooldown(false), 3000);
    } catch (error: unknown) {
      const errData = (error as {
        response?: { data?: { code?: string; error?: string; distance?: number; allowedRadius?: number } };
      })?.response?.data;
      if (errData?.code === "BIOMETRIC_REQUIRED") {
        pendingBiometricTokenRef.current = null;
        setBiometricModal({
          action,
          title: "Phone Biometric Verification Required",
          message: errData.error || "Please verify with your phone's Fingerprint, Face ID, or Screen Lock.",
          canLinkDevice: Boolean(biometricStatusRef.current?.enrolledCount),
          canRetry: true,
        });
      } else if (errData?.code === "LOCATION_REQUIRED") {
        setLocationErrorMsg(errData.error || "Location is needed to clock in.");
        setShowLocationModal(true);
      } else if (errData?.code === "OUT_OF_OFFICE_RANGE") {
        setOutOfRangeData({
          distance: errData.distance ?? 0,
          allowedRadius: errData.allowedRadius || geofence.allowedRadius,
        });
        setShowOutOfRangeModal(true);
      } else {
        pendingBiometricTokenRef.current = null;
        const msg = error instanceof Error ? error.message : "";
        toast.error(errData?.error || msg || "Operation failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleButtonClick = () => {
    if (loading || cooldown || detectingLocation || verifyingBiometric) return;
    if (isClockedIn) {
      // Require explicit confirmation + biometrics before clocking out
      setShowConfirmModal(true);
    } else {
      void performAttendance("CLOCK_IN");
    }
  };

  return (
    <>
      {/* Critical Attendance Verdict Alert: Absent / Correction Required */}
      {isAbsentToday && (
        <div className="mb-3 sm:mb-4 relative overflow-hidden p-3 sm:p-4 rounded-xl bg-rose-50/80 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 animate-fade-in">
          <div className="hidden md:block absolute left-0 top-0 bottom-0 w-1 bg-rose-600" />
          <div className="flex items-start gap-3 md:pl-1">
            <div className="hidden sm:flex w-10 h-10 rounded-lg bg-rose-100 text-rose-700 items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0 w-full">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex sm:hidden w-6 h-6 rounded-md bg-rose-100 text-rose-700 items-center justify-center shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-rose-600 text-white">
                  Marked Absent Today
                </span>
                <span className="hidden sm:inline text-xs font-medium text-rose-700">
                  Correction opens tomorrow
                </span>
              </div>
              <p className="text-xs text-slate-700 font-medium mt-1.5 sm:mt-1 leading-snug" title={todayRecord?.verdict || undefined}>
                {todayRecord?.verdict ? formatShortVerdict(todayRecord.verdict) : "Clocked in after 10:30 AM or exceeded late quota."}{" "}
                <span className="text-rose-600 font-medium">
                  Regularize from tomorrow via Correction or Sick/Casual Leave.
                </span>
              </p>
            </div>
          </div>

          <div className="w-full sm:w-auto justify-center shrink-0 inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2.5 rounded-xl text-xs font-semibold bg-rose-100/90 border border-rose-200 text-rose-800 shadow-2xs">
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-600 shrink-0" />
            <span>Correction Available Tomorrow</span>
          </div>
        </div>
      )}

      {/* Top Status & Attendance Metrics Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden transition-all duration-200 hover:shadow-md">
        <div className="p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 md:gap-6">
          {/* Left Info: Live Clock & Status Badge */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 min-w-0">
            <div
              className={`hidden sm:flex w-12 h-12 rounded-2xl items-center justify-center shrink-0 shadow-sm ${isAbsentToday
                ? "bg-rose-50 text-rose-600 border border-rose-200"
                : isClockedIn
                  ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                  : hasPunchedToday
                    ? "bg-amber-50 text-amber-600 border border-amber-200"
                    : "bg-indigo-50 text-indigo-600 border border-indigo-200"
                }`}
            >
              <Clock className="w-6 h-6" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                {/* Inline Mobile Clock Icon aligned with time */}
                <div
                  className={`flex sm:hidden w-9 h-9 rounded-xl items-center justify-center shrink-0 ${isAbsentToday
                    ? "bg-rose-50 text-rose-600 border border-rose-200"
                    : isClockedIn
                      ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                      : hasPunchedToday
                        ? "bg-amber-50 text-amber-600 border border-amber-200"
                        : "bg-indigo-50 text-indigo-600 border border-indigo-200"
                    }`}
                >
                  <Clock className="w-4 h-4" />
                </div>

                <span className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight font-mono tabular-nums whitespace-nowrap">
                  <LiveClockText mode="time" />
                </span>

                {/* Status Badge */}
                {isClockedIn ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block shrink-0" />
                    Currently Clocked In
                  </span>
                ) : hasPunchedToday ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full bg-amber-500 inline-block shrink-0" />
                    Clocked Out (Break / Paused)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200 shadow-2xs whitespace-nowrap">
                    <span className="w-2 h-2 rounded-full bg-slate-400 inline-block shrink-0" />
                    Not Checked In Today
                  </span>
                )}
              </div>

              {/* Meta Pills (Late Buffer + Geofence) */}
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {lateAllowance && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold border shadow-2xs whitespace-nowrap ${lateAllowance.used >= 5
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : lateAllowance.used >= 3
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    title="10:20 AM – 10:30 AM late buffer allowed only 5 times per month"
                  >
                    <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                    Late Buffer: {lateAllowance.used}/{lateAllowance.max} used
                  </span>
                )}

                {isLocationExempt ? (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs whitespace-nowrap"
                    title="Location-independent clock-in enabled (Office geofence bypassed)"
                  >
                    <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Location Exempt
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs whitespace-nowrap"
                    title={`Office GPS Location: ${geofence.latitude}° N, ${geofence.longitude}° E (${geofence.allowedRadius}m Perimeter Enforced)`}
                  >
                    <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    Office Geofence ({geofence.allowedRadius}m)
                  </span>
                )}

                {isMobilePwa && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold border shadow-2xs whitespace-nowrap ${biometricStatus?.enrolledCount
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    title="Phone Fingerprint / Face ID / Screen Lock required on Clock In and Clock Out"
                  >
                    <Fingerprint
                      className={`w-3.5 h-3.5 shrink-0 ${biometricStatus?.enrolledCount ? "text-emerald-600" : "text-indigo-600"
                        }`}
                    />
                    {biometricStatus?.enrolledCount ? "Biometrics Linked" : "Biometric Punch Lock"}
                  </span>
                )}
              </div>

              <div className="text-xs text-slate-500 mt-2 space-y-0.5 sm:space-y-0 sm:flex sm:items-center sm:gap-1.5 sm:flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span>
                    <LiveClockText mode="date" />
                  </span>
                  <span>•</span>
                  <span className="text-slate-600 font-medium">
                    {punchesCount > 0 ? `${punchesCount} punch${punchesCount > 1 ? "es" : ""} recorded today` : "No punches logged yet"}
                  </span>
                </div>
                {todayRecord?.verdict && (
                  <>
                    <span className="hidden sm:inline">•</span>
                    <span className={`block sm:inline font-medium ${isAbsentToday ? "text-rose-600" : "text-slate-700"}`} title={todayRecord.verdict}>
                      {formatShortVerdict(todayRecord.verdict)}
                    </span>
                  </>
                )}
              </div>

              {isAbsentToday && (
                <div className="mt-3 grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2">
                  <div
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-semibold bg-rose-50 border border-rose-200 text-rose-800 shadow-2xs"
                    title="Per company policy, attendance correction for today can only be applied from tomorrow (the next day) once the shift concludes."
                  >
                    <Clock className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>Correction Opens Tomorrow</span>
                  </div>
                  {onOpenLeave && (
                    <button
                      type="button"
                      onClick={() => onOpenLeave(new Date().toISOString().split("T")[0])}
                      className="w-full sm:w-auto max-md:min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-bold max-md:bg-[#007aff] bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs transition-all cursor-pointer"
                    >
                      <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                      <span>Apply Leave (Sick / Casual)</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Stats: First In, Last Out & Final Work Duration */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 w-full md:w-auto">
            <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-100 min-w-0 sm:min-w-[125px]">
              <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                <span className="sm:hidden">First In</span>
                <span className="hidden sm:inline">First In (Official)</span>
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-800 mt-0.5 block font-mono tabular-nums whitespace-nowrap">
                {formatTime(todayRecord?.checkIn)}
              </span>
            </div>

            <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-100 min-w-0 sm:min-w-[125px]">
              <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                <span className="sm:hidden">Last Out</span>
                <span className="hidden sm:inline">Last Out (Official)</span>
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-800 mt-0.5 block font-mono tabular-nums whitespace-nowrap">
                {formatTime(todayRecord?.checkOut)}
              </span>
            </div>

            <div className="p-2.5 sm:p-3 bg-slate-50 rounded-xl border border-slate-100 min-w-0 sm:min-w-[125px]">
              <span className="text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider block truncate">
                <span className="sm:hidden">Work Hrs</span>
                <span className="hidden sm:inline">Final Work Duration</span>
              </span>
              <span className="text-xs sm:text-sm font-bold text-indigo-600 mt-0.5 block font-mono tabular-nums whitespace-nowrap">
                {todayRecord?.workingHours != null && todayRecord.workingHours >= 0 && todayRecord.workingHours <= 24
                  ? formatWorkingHours(todayRecord.workingHours)
                  : isClockedIn
                    ? "Tracking..."
                    : "—"}
              </span>
            </div>
          </div>
        </div>

        {/* Policy Note Footer */}
        <div className="px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-start sm:items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />
            <span className="text-[11px] leading-relaxed text-slate-600">
              <strong>Official Hours:</strong> 10:00 AM – 6:00 PM • <strong>Grace Period:</strong> 10:00 – 10:20 AM (Allowed) • <strong>Late Buffer:</strong> 10:20 – 10:30 AM (Max 5/mo) • <strong>After 10:30 AM:</strong> Marked Absent (Apply for correction or Leave Without Pay).
            </span>
          </div>
        </div>
      </div>

      {/* Fixed Bottom-Right Clock In / Clock Out Floating Button */}
      <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 md:bottom-6 md:right-6 z-30">
        <button
          onClick={handleButtonClick}
          disabled={loading || cooldown || detectingLocation || verifyingBiometric}
          aria-label={
            verifyingBiometric
              ? "Verifying phone biometrics"
              : detectingLocation
                ? "Verifying GPS"
                : loading
                  ? "Recording attendance"
                  : cooldown
                    ? "Attendance updated"
                    : isClockedIn
                      ? "Clock Out"
                      : hasPunchedToday
                        ? "Clock In Again"
                        : "Clock In"
          }
          title={
            verifyingBiometric
              ? "Verifying Phone Biometrics..."
              : detectingLocation
                ? "Verifying GPS..."
                : loading
                  ? "Recording..."
                  : cooldown
                    ? "Updated"
                    : isClockedIn
                      ? "Clock Out"
                      : hasPunchedToday
                        ? "Clock In Again"
                        : "Clock In"
          }
          className={`max-md:w-14 max-md:h-14 max-md:p-0 max-md:justify-center max-md:gap-0 md:px-6 md:py-4 rounded-full md:rounded-2xl text-white font-semibold md:font-bold text-xs md:text-sm shadow-xl transition-all duration-200 flex items-center md:gap-3.5 cursor-pointer active:scale-95 group ${loading || cooldown || detectingLocation || verifyingBiometric
            ? "bg-slate-500 cursor-not-allowed opacity-80"
            : isClockedIn
              ? "max-md:bg-[#ff3b30] bg-rose-600 hover:bg-rose-700 md:shadow-rose-600/30"
              : "max-md:bg-[#007aff] bg-indigo-600 hover:bg-indigo-700 md:shadow-indigo-600/30"
            }`}
        >
          {verifyingBiometric ? (
            <>
              <Fingerprint className="w-6 h-6 md:w-5 md:h-5 animate-pulse" />
              <span className="hidden md:inline">Verify Biometrics...</span>
            </>
          ) : detectingLocation ? (
            <>
              <Loader2 className="w-6 h-6 md:w-5 md:h-5 animate-spin" />
              <span className="hidden md:inline">Verifying GPS...</span>
            </>
          ) : loading ? (
            <>
              <Loader2 className="w-6 h-6 md:w-5 md:h-5 animate-spin" />
              <span className="hidden md:inline">Recording...</span>
            </>
          ) : cooldown ? (
            <>
              <Clock className="w-6 h-6 md:w-5 md:h-5 text-slate-200" />
              <span className="hidden md:inline">Updated</span>
            </>
          ) : isClockedIn ? (
            <>
              <div className="md:w-9 md:h-9 md:rounded-xl md:bg-white/20 flex items-center justify-center shrink-0 group-hover:rotate-12 transition-transform">
                <LogOut className="w-6 h-6 md:w-5 md:h-5 text-white" />
              </div>
              <div className="hidden md:block text-left">
                <span className="block text-sm font-extrabold leading-tight">Clock Out</span>
                <span className="text-[10px] font-medium text-rose-100/90 block">
                  {isMobilePwa ? "Biometrics Required" : "Click to confirm exit"}
                </span>
              </div>
            </>
          ) : hasPunchedToday ? (
            <>
              <div className="md:w-9 md:h-9 md:rounded-xl md:bg-white/20 flex items-center justify-center shrink-0 group-hover:-rotate-12 transition-transform">
                <Fingerprint className="w-7 h-7 text-white md:hidden" />
                <LogIn className="hidden md:block w-5 h-5 text-white" />
              </div>
              <div className="hidden md:block text-left">
                <span className="block text-sm font-extrabold leading-tight">Clock In Again</span>
                <span className="text-[10px] font-medium text-indigo-100/90 block">
                  {isMobilePwa ? "Biometrics + GPS" : "Resume Session"}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="md:w-9 md:h-9 md:rounded-xl md:bg-white/20 flex items-center justify-center shrink-0 group-hover:-rotate-12 transition-transform">
                <Fingerprint className="w-7 h-7 text-white md:hidden" />
                <LogIn className="hidden md:block w-5 h-5 text-white" />
              </div>
              <div className="hidden md:block text-left">
                <span className="block text-sm font-extrabold leading-tight">Clock In</span>
                <span className="text-[10px] font-medium text-indigo-100/90 block">
                  {isMobilePwa ? "Biometrics + GPS" : "Office GPS Verified"}
                </span>
              </div>
            </>
          )}
        </button>
      </div>

      {/* Clock Out Confirmation Modal: 100% Prevents Accidental Touch / Double-Click Clock-Outs */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/55 animate-fade-in"
          onClick={() => setShowConfirmModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-md w-full p-6 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4 border border-rose-100">
              <LogOut className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-slate-900">Confirm Clock-Out</h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Are you sure you want to end your active session and record your clock-out for today?
            </p>

            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-slate-500">First In Recorded:</span>
                <span className="font-bold text-slate-800 font-mono">{formatTime(todayRecord?.checkIn)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span className="text-slate-500">Punches Logged:</span>
                <span className="font-bold text-indigo-600 font-mono">{punchesCount}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-200/60">
                <span className="font-semibold text-slate-700">Current Clock-Out Time:</span>
                <span className="font-extrabold text-slate-900 font-mono text-xs sm:text-sm">
                  <LiveClockText mode="seconds" />
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={loading}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Keep Working
              </button>
              <button
                type="button"
                onClick={() => void performAttendance("CLOCK_OUT")}
                disabled={loading || verifyingBiometric}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/20 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-60"
              >
                {verifyingBiometric ? (
                  <>
                    <Fingerprint className="w-4 h-4 animate-pulse" />
                    <span>Verify Biometrics...</span>
                  </>
                ) : loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Recording...</span>
                  </>
                ) : isMobilePwa ? (
                  <>
                    <Fingerprint className="w-4 h-4" />
                    <span>Verify & Clock Out</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-4 h-4" />
                    <span>Yes, Clock Out</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Location Permission Required Error Modal */}
      {showLocationModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/55 animate-fade-in"
          onClick={() => setShowLocationModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-md w-full p-6 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4 border border-amber-200 shadow-2xs">
              <MapPin className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-slate-900">Location Access Needed</h3>
            <p className="text-xs text-slate-500 mt-1">
              To clock in, DS-Nexus must verify that you are physically present at the office premises.
            </p>

            {locationErrorMsg && (
              <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200/90 text-xs text-amber-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="font-medium leading-relaxed">{locationErrorMsg}</p>
              </div>
            )}

            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs space-y-2">
              <span className="font-bold text-slate-800 block">How to enable location:</span>
              <ol className="list-decimal list-inside space-y-1 text-slate-600">
                <li>Turn ON Location/GPS on your device.</li>
                <li>When prompted by your browser, tap <strong>Allow</strong>.</li>
                <li>If blocked, tap the lock/settings icon near the website URL to reset permission.</li>
              </ol>
            </div>

            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLocationModal(false);
                  void performAttendance("CLOCK_IN", { reuseBiometricOnGeoRetry: true });
                }}
                disabled={detectingLocation || loading || verifyingBiometric}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-2"
              >
                {detectingLocation ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Detecting Location...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Turn On & Try Again</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Out of Office Perimeter Error Modal */}
      {showOutOfRangeModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/55 animate-fade-in"
          onClick={() => setShowOutOfRangeModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-md w-full p-6 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4 border border-rose-200 shadow-2xs">
              <Navigation className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-slate-900">Out of Office Perimeter</h3>
            <p className="text-xs text-slate-500 mt-1">
              Your punch-in was rejected because your GPS coordinates were detected outside the authorized office boundary.
            </p>

            {outOfRangeData && (
              <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-slate-500">Your Current Distance:</span>
                  <span className="font-extrabold text-rose-600 text-sm font-mono">
                    {outOfRangeData.distance} meters away
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span className="text-slate-500">Allowed Office Radius:</span>
                  <span className="font-bold text-emerald-600 font-mono">
                    Within {outOfRangeData.allowedRadius} meters
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200/60 flex items-center gap-1.5 text-slate-500 text-[11px]">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Office Geofence: {geofence.latitude}° N, {geofence.longitude}° E</span>
                </div>
              </div>
            )}

            <p className="text-xs text-slate-600 mt-3 bg-amber-50 p-3 rounded-xl border border-amber-200/70 leading-relaxed">
              Please ensure you are physically inside the office premises. If you are already at your desk, step closer to a window or open area to enhance satellite accuracy, then tap Retry.
            </p>

            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowOutOfRangeModal(false)}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowOutOfRangeModal(false);
                  void performAttendance("CLOCK_IN", { reuseBiometricOnGeoRetry: true });
                }}
                disabled={detectingLocation || loading || verifyingBiometric}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center gap-2"
              >
                {detectingLocation ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying GPS...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>Retry Location</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Phone Biometric Verification / Device Link Modal */}
      {biometricModal && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-slate-900/55 animate-fade-in"
          onClick={() => setBiometricModal(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-100 max-w-md w-full p-6 animate-slide-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4 border border-indigo-200 shadow-2xs">
              <Fingerprint className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-bold text-slate-900">{biometricModal.title}</h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">
              {biometricModal.message}
            </p>

            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-slate-800">
                <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Supported Phone Verification</span>
              </div>
              <p className="leading-relaxed">
                Uses your phone&apos;s native Fingerprint, Face ID, Pattern, or Device PIN directly via WebAuthn.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 mt-6">
              <button
                type="button"
                onClick={() => setBiometricModal(null)}
                disabled={verifyingBiometric || loading}
                className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              {biometricModal.canLinkDevice && (
                <button
                  type="button"
                  onClick={() => {
                    const targetAction = biometricModal.action;
                    setBiometricModal(null);
                    void performAttendance(targetAction, { forceEnroll: true });
                  }}
                  disabled={verifyingBiometric || loading}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Link This Phone</span>
                </button>
              )}

              {biometricModal.canRetry && (
                <button
                  type="button"
                  onClick={() => {
                    const targetAction = biometricModal.action;
                    setBiometricModal(null);
                    void performAttendance(targetAction);
                  }}
                  disabled={verifyingBiometric || loading}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-md shadow-indigo-600/20 transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>Verify Phone Biometrics</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CheckInButton;