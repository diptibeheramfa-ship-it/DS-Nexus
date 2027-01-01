import React, { useState, useRef, useEffect } from "react";
import { Play, Pause, Volume2 } from "lucide-react";

interface AudioPlayerProps {
  url: string;
  duration?: number;
  isMe?: boolean;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  url,
  duration = 0,
  isMe = false,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = new Audio(url);
    audioRef.current = audio;

    audio.onloadedmetadata = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setTotalDuration(Math.round(audio.duration));
      }
    };

    audio.ontimeupdate = () => {
      setCurrentTime(Math.round(audio.currentTime));
    };

    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    return () => {
      audio.pause();
      audio.src = "";
    };
  }, [url]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch((e) => {
        console.error("Audio playback error:", e);
      });
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
      setCurrentTime(newTime);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  return (
    <div
      className={`flex items-center gap-2.5 p-2 rounded-xl transition-all ${
        isMe
          ? "bg-white/80 text-slate-800 border border-purple-200"
          : "bg-white/80 text-slate-800 border border-slate-300/70"
      }`}
      style={{ minWidth: "220px", maxWidth: "300px" }}
    >
      <button
        type="button"
        onClick={togglePlay}
        className={`size-8 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer shadow-xs ${
          isMe
            ? "bg-purple-600 text-white hover:bg-purple-700"
            : "bg-indigo-600 text-white hover:bg-indigo-700"
        }`}
        title={isPlaying ? "Pause" : "Play Voice Note"}
      >
        {isPlaying ? <Pause className="size-4 fill-current" /> : <Play className="size-4 ml-0.5 fill-current" />}
      </button>

      <div className="flex-1 flex flex-col justify-center min-w-0">
        {/* Custom Progress Scrub Bar */}
        <div className="relative w-full flex items-center h-4">
          <input
            type="range"
            min={0}
            max={totalDuration || 1}
            value={currentTime}
            onChange={handleSeek}
            className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-300/60 accent-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between text-[10px] font-mono mt-0.5 opacity-80">
          <span>{formatTime(currentTime)}</span>
          <span className="flex items-center gap-1">
            <Volume2 className="size-2.5" />
            <span>{formatTime(totalDuration || currentTime)}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
