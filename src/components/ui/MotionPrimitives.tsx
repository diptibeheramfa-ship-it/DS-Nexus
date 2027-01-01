import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";

const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const isFinePointer = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(pointer: fine)").matches;

/**
 * 2. Skeleton Handoff
 * Smoothly dissolves from a skeleton state into loaded content with zero snap.
 */
interface SkeletonHandoffProps {
  loading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const SkeletonHandoff: React.FC<SkeletonHandoffProps> = ({
  loading,
  skeleton,
  children,
  className = "",
}) => {
  if (loading) {
    return (
      <div key="skeleton" className={`handoff-enter ${className}`}>
        {skeleton}
      </div>
    );
  }
  return (
    <div key="content" className={`handoff-enter ${className}`}>
      {children}
    </div>
  );
};

/**
 * 3. Tab Pill Glide
 * Renders an automatically measured, spring-gliding pill behind `[data-tab-active="true"]` items.
 */
interface SlidingTabGroupProps {
  children: React.ReactNode;
  activeKey: string;
  className?: string;
  pillClassName?: string;
  role?: string;
  "aria-label"?: string;
}

export const SlidingTabGroup: React.FC<SlidingTabGroupProps> = ({
  children,
  activeKey,
  className = "",
  pillClassName = "bg-white rounded-lg shadow-2xs",
  role,
  "aria-label": ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);

  const updatePill = useCallback((instant = false) => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const activeEl = container.querySelector<HTMLElement>('[data-tab-active="true"]');
    if (!activeEl) {
      pill.style.opacity = "0";
      return;
    }

    const prevTransition = pill.style.transition;
    if (instant || prefersReducedMotion()) {
      pill.style.transition = "none";
    }
    pill.style.opacity = "1";
    pill.style.width = `${activeEl.offsetWidth}px`;
    pill.style.height = `${activeEl.offsetHeight}px`;
    pill.style.transform = `translate3d(${activeEl.offsetLeft}px, ${activeEl.offsetTop}px, 0)`;

    if (instant) {
      void pill.offsetWidth;
      pill.style.transition = prevTransition || "";
    }
  }, []);

  useLayoutEffect(() => {
    updatePill(false);
  }, [activeKey, updatePill]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => updatePill(true));
    observer.observe(container);
    Array.from(container.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [activeKey, updatePill]);

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      className={`relative ${className}`}
    >
      <span
        ref={pillRef}
        aria-hidden="true"
        className={`pointer-events-none absolute top-0 left-0 z-0 transition-[transform,width,height,opacity] duration-280 ease-[cubic-bezier(0.22,1,0.36,1)] ${pillClassName}`}
        style={{ opacity: 0 }}
      />
      {children}
    </div>
  );
};

/**
 * 4. Toggle Squash
 * Elastic iOS-style switch whose thumb stretches horizontally while sliding/pressed.
 */
interface SquashSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}

export const SquashSwitch: React.FC<SquashSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  id,
  "aria-label": ariaLabel,
}) => {
  const [squashing, setSquashing] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  const handleToggle = () => {
    if (disabled) return;
    setSquashing(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setSquashing(false), 240);
    onChange(!checked);
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={handleToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? "bg-blue-600" : "bg-slate-300"
      }`}
    >
      <span
        className={`pointer-events-none block h-5 rounded-full bg-white shadow-sm transition-[transform,width] duration-220 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          squashing ? "w-6.5" : "w-5"
        } ${
          checked
            ? squashing
              ? "translate-x-3.5"
              : "translate-x-5"
            : "translate-x-0"
        }`}
      />
    </button>
  );
};

function useMagneticMotion(enabled: boolean, disabled: boolean | undefined, strength: number) {
  const elementRef = useRef<HTMLButtonElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    []
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!enabled || disabled || prefersReducedMotion() || !isFinePointer()) return;
      const el = elementRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1)) * strength;
      const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1)) * strength;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
      });
    },
    [enabled, disabled, strength]
  );

  const handleMouseLeave = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const el = elementRef.current;
    if (el) el.style.transform = "";
  }, []);

  return { elementRef, handleMouseMove, handleMouseLeave };
}

/**
 * 6. Magnetic Button
 * Subtle cursor-following attraction on desktop fine pointers with spring return.
 */
interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
}

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 4,
  className = "",
  children,
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const { elementRef, handleMouseMove, handleMouseLeave } = useMagneticMotion(
    true,
    disabled,
    strength
  );

  return (
    <button
      ref={elementRef}
      disabled={disabled}
      onMouseMove={(e) => {
        onMouseMove?.(e);
        handleMouseMove(e);
      }}
      onMouseLeave={(e) => {
        onMouseLeave?.(e);
        handleMouseLeave();
      }}
      className={`transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

/**
 * 7a. Button to Progress
 * Action CTA that morphs smoothly into an inline progress sweep & completion checkmark.
 */
interface ProgressActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  progress?: number | null; // 0..100 or indeterminate if omitted
  done?: boolean;
  loadingLabel?: string;
  doneLabel?: string;
  icon?: React.ReactNode;
  magnetic?: boolean;
  magneticStrength?: number;
}

export const ProgressActionButton: React.FC<ProgressActionButtonProps> = ({
  loading = false,
  progress = null,
  done = false,
  loadingLabel = "Saving...",
  doneLabel = "Saved",
  icon,
  magnetic = false,
  magneticStrength = 4,
  children,
  className = "",
  disabled,
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const clamped = progress !== null ? Math.max(4, Math.min(100, progress)) : null;
  const isDisabled = Boolean(disabled || loading);
  const { elementRef, handleMouseMove, handleMouseLeave } = useMagneticMotion(
    magnetic,
    isDisabled,
    magneticStrength
  );

  return (
    <button
      ref={elementRef}
      disabled={isDisabled}
      onMouseMove={(e) => {
        onMouseMove?.(e);
        handleMouseMove(e);
      }}
      onMouseLeave={(e) => {
        onMouseLeave?.(e);
        handleMouseLeave();
      }}
      className={`relative overflow-hidden transition-all duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] ${
        loading ? "min-w-[120px]" : ""
      } ${className}`}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 bg-white/25 transition-[width] duration-200 ${
            clamped === null ? "w-full animate-progress-sweep" : ""
          }`}
          style={clamped !== null ? { width: `${clamped}%` } : undefined}
        />
      )}
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {loading ? (
          <>
            <Loader2 className="size-3.5 animate-spin shrink-0" />
            <span>{loadingLabel}</span>
          </>
        ) : done ? (
          <>
            <Check className="size-3.5 shrink-0 handoff-enter" />
            <span>{doneLabel}</span>
          </>
        ) : (
          <>
            {icon}
            {children}
          </>
        )}
      </span>
    </button>
  );
};

/**
 * 7b. Velocity Tilt
 * Subtle 3D tilt responding to pointer velocity and settling back smoothly on stop/leave.
 */
interface VelocityTiltCardProps {
  children: React.ReactNode;
  className?: string;
  maxTiltDeg?: number;
}

export const VelocityTiltCard: React.FC<VelocityTiltCardProps> = ({
  children,
  className = "",
  maxTiltDeg = 3.2,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const prevRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const decayTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (decayTimerRef.current) window.clearTimeout(decayTimerRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    []
  );

  const resetTilt = useCallback(() => {
    const el = cardRef.current;
    if (el) el.style.transform = "";
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion() || !isFinePointer()) return;
    const el = cardRef.current;
    if (!el) return;

    const now = performance.now();
    const prev = prevRef.current;
    prevRef.current = { x: e.clientX, y: e.clientY, t: now };
    if (!prev) return;

    const dt = Math.max(8, now - prev.t);
    const vx = (e.clientX - prev.x) / dt;
    const vy = (e.clientY - prev.y) / dt;

    const rotY = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, vx * 1.8));
    const rotX = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, -vy * 1.8));

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.transform = `perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
    });

    if (decayTimerRef.current) window.clearTimeout(decayTimerRef.current);
    decayTimerRef.current = window.setTimeout(resetTilt, 140);
  };

  const handleMouseLeave = () => {
    prevRef.current = null;
    if (decayTimerRef.current) window.clearTimeout(decayTimerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    resetTilt();
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`transition-transform duration-240 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${className}`}
    >
      {children}
    </div>
  );
};

/**
 * 8. Hold to Confirm
 * Requires holding down for `durationMs` while filling a progress track before invoking `onConfirm`.
 */
interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  durationMs?: number;
  disabled?: boolean;
  loading?: boolean;
  idleLabel?: string;
  holdingLabel?: string;
  loadingLabel?: string;
  icon?: React.ReactNode;
  className?: string;
}

export const HoldToConfirmButton: React.FC<HoldToConfirmButtonProps> = ({
  onConfirm,
  durationMs = 850,
  disabled = false,
  loading = false,
  idleLabel = "Hold to Delete",
  holdingLabel = "Keep holding...",
  loadingLabel = "Deleting...",
  icon,
  className = "",
}) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const firedRef = useRef<boolean>(false);

  const cancelHold = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => cancelHold, [cancelHold]);

  const startHold = () => {
    if (disabled || loading) return;
    cancelHold();
    firedRef.current = false;
    startRef.current = performance.now();
    setHolding(true);

    const step = (now: number) => {
      const pct = Math.min(100, ((now - startRef.current) / durationMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (!firedRef.current) {
          firedRef.current = true;
          cancelHold();
          onConfirm();
        }
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  return (
    <button
      type="button"
      disabled={disabled || loading}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") {
          cancelHold();
        }
      }}
      aria-label={idleLabel}
      className={`relative overflow-hidden select-none touch-none transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        holding ? "scale-[0.97]" : ""
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 bg-black/25 pointer-events-none"
        style={{ width: `${progress}%`, transition: holding ? "none" : "width 180ms ease-out" }}
      />
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {loading ? (
          <>
            <Loader2 className="size-3.5 animate-spin shrink-0" />
            <span>{loadingLabel}</span>
          </>
        ) : (
          <>
            {icon}
            <span>{holding ? holdingLabel : idleLabel}</span>
          </>
        )}
      </span>
    </button>
  );
};

/**
 * 9. Liquid Heart
 * SVG heart featuring a rising animated liquid wave fill + elastic bounce + burst droplets.
 */
interface LiquidHeartButtonProps {
  liked: boolean;
  onToggle: (e: React.MouseEvent<HTMLButtonElement>) => void;
  size?: number;
  className?: string;
  title?: string;
}

export const LiquidHeartButton: React.FC<LiquidHeartButtonProps> = ({
  liked,
  onToggle,
  size = 15,
  className = "",
  title = "Love",
}) => {
  const clipId = useId();
  const [burstKey, setBurstKey] = useState(0);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!liked) {
      setBurstKey((k) => k + 1);
    }
    onToggle(e);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={liked}
      aria-label={title}
      title={title}
      className={`relative inline-flex items-center justify-center cursor-pointer transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-90 ${
        liked ? "liquid-heart-pop" : ""
      } ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        className="overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </clipPath>
        </defs>

        {/* Liquid Wave Layer clipped inside the heart shape */}
        <g clipPath={`url(#${clipId})`}>
          <path
            d="M0 10 Q6 7 12 10 T24 10 T36 10 T48 10 V28 H0 Z"
            fill="#f43f5e"
            className={liked ? "liquid-wave-fill" : "liquid-wave-empty"}
          />
        </g>

        {/* Crisp Heart Outline */}
        <path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          stroke={liked ? "#e11d48" : "currentColor"}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Burst Droplet Particles on Like */}
        {burstKey > 0 && liked && (
          <g key={burstKey} className="liquid-heart-droplets">
            <circle cx="12" cy="1" r="1.4" fill="#fb7185" />
            <circle cx="21" cy="5" r="1.2" fill="#f43f5e" />
            <circle cx="22" cy="14" r="1.3" fill="#fda4af" />
            <circle cx="3" cy="5" r="1.2" fill="#f43f5e" />
            <circle cx="2" cy="14" r="1.3" fill="#fda4af" />
            <circle cx="12" cy="23" r="1.2" fill="#fb7185" />
          </g>
        )}
      </svg>
    </button>
  );
};
