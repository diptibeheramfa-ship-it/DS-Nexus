import React, { useState, useEffect, useRef } from "react";
import { Mic, Trash2, Send, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";

interface AudioRecorderProps {
  onRecordingComplete: (audioData: {
    url: string;
    duration: number;
    size: number;
    name: string;
  }) => void;
  onCancel: () => void;
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({
  onRecordingComplete,
  onCancel,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const cleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors if recorder already inactive
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setError(null);
        audioChunksRef.current = [];
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;

        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
          }
        };

        mediaRecorder.start(200); // 200ms timeslices
        setIsRecording(true);
        setDuration(0);

        timerRef.current = setInterval(() => {
          setDuration((prev) => prev + 1);
        }, 1000);
      } catch (err: unknown) {
        if (!cancelled) {
          console.error("Microphone access error:", err);
          const errName = err instanceof Error ? err.name : "";
          const msg =
            errName === "NotAllowedError"
              ? "Microphone access denied. Please allow microphone permissions."
              : "Failed to access microphone.";
          setError(msg);
          toast.error(msg);
        }
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  const handleStopAndSend = () => {
    if (!mediaRecorderRef.current || !isRecording) return;

    const recorder = mediaRecorderRef.current;
    recorder.onstop = async () => {
      const audioBlob = new Blob(audioChunksRef.current, {
        type: recorder.mimeType || "audio/webm",
      });
      const recordedDuration = Math.max(1, duration);

      // Convert Blob to base64 Data URL for instant, reliable persistence
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Audio = reader.result as string;
        onRecordingComplete({
          url: base64Audio,
          duration: recordedDuration,
          size: audioBlob.size,
          name: `Voice-Note-${new Date().toISOString().slice(11, 19).replace(/:/g, "-")}.webm`,
        });
      };
      reader.readAsDataURL(audioBlob);
    };

    cleanup();
    setIsRecording(false);
  };

  const handleCancel = () => {
    cleanup();
    setIsRecording(false);
    onCancel();
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  if (error) {
    return (
      <div className="flex items-center justify-between px-3 py-2 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs w-full">
        <div className="flex items-center gap-1.5 min-w-0">
          <AlertCircle className="size-4 shrink-0 text-rose-600" />
          <span className="truncate">{error}</span>
        </div>
        <button
          type="button"
          onClick={handleCancel}
          className="ml-2 font-bold hover:underline cursor-pointer text-xs shrink-0"
        >
          Dismiss
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between px-3 py-1.5 bg-rose-50/90 border border-rose-200 rounded-xl w-full animate-in fade-in duration-150 shadow-2xs">
      <div className="flex items-center gap-2.5">
        <span className="relative flex size-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full size-3 bg-rose-600"></span>
        </span>
        <div className="flex items-center gap-1.5">
          <Mic className="size-3.5 text-rose-600" />
          <span className="text-xs font-mono font-bold text-rose-700">
            {formatTimer(duration)}
          </span>
          <span className="text-[11px] text-rose-500 hidden sm:inline">Recording voice note...</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleCancel}
          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer"
          title="Cancel recording"
        >
          <Trash2 className="size-4" />
        </button>
        <button
          type="button"
          onClick={handleStopAndSend}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
          title="Send voice note"
        >
          <Send className="size-3" />
          <span>Send</span>
        </button>
      </div>
    </div>
  );
};
