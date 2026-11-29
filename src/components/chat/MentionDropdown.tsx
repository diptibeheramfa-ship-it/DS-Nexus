import React, { useEffect, useRef } from "react";
import { Users } from "lucide-react";
import type { StakeholderMember } from "./types";

interface MentionDropdownProps {
  query: string;
  members: StakeholderMember[];
  onSelect: (mention: { name: string; userId?: string; isAll?: boolean }) => void;
  onClose: () => void;
  selectedIndex: number;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
}

const getInitials = (name: string) => {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getAvatarBg = (name: string) => {
  const gradients = [
    "from-emerald-500 to-teal-700",
    "from-blue-500 to-indigo-700",
    "from-purple-500 to-indigo-800",
    "from-amber-500 to-orange-700",
    "from-rose-500 to-pink-700",
    "from-cyan-500 to-blue-700",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return gradients[Math.abs(hash) % gradients.length];
};

export const MentionDropdown: React.FC<MentionDropdownProps> = ({
  query,
  members,
  onSelect,
  onClose,
  selectedIndex,
  setSelectedIndex,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);

  const cleanQ = query.toLowerCase().trim();
  const showAll = "all".includes(cleanQ) || cleanQ === "";
  const showMe = "me".includes(cleanQ) || cleanQ === "";

  const filteredMembers = members.filter((m) =>
    cleanQ ? m.name.toLowerCase().includes(cleanQ) || m.department?.toLowerCase().includes(cleanQ) : true
  );

  const totalOptions = (showAll ? 1 : 0) + (showMe ? 1 : 0) + filteredMembers.length;

  useEffect(() => {
    if (selectedIndex >= totalOptions && totalOptions > 0) {
      setSelectedIndex(0);
    }
  }, [totalOptions, selectedIndex, setSelectedIndex]);

  // Smooth scroll selected item into view
  useEffect(() => {
    if (selectedItemRef.current) {
      selectedItemRef.current.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIndex]);

  // Click outside listener
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [onClose]);

  if (totalOptions === 0) return null;

  let currentIndex = 0;

  return (
    <div
      ref={containerRef}
      className="absolute bottom-full left-2 sm:left-4 mb-2 bg-[#111b21] border border-[#222e35] shadow-2xl rounded-2xl p-1.5 z-50 w-76 sm:w-88 max-h-80 overflow-y-auto animate-in fade-in slide-in-from-bottom-2 duration-150"
      style={{
        scrollbarWidth: "thin",
        scrollbarColor: "#374248 transparent",
      }}
    >
      {/* 1. @all Option (WhatsApp Web style) */}
      {showAll && (() => {
        const itemIdx = currentIndex++;
        const isSelected = selectedIndex === itemIdx;
        return (
          <button
            key="mention-all"
            ref={isSelected ? selectedItemRef : null}
            type="button"
            onClick={() => onSelect({ name: "all", isAll: true })}
            onMouseEnter={() => setSelectedIndex(itemIdx)}
            className={`w-full px-3 py-2.5 text-left flex items-center gap-3 rounded-xl transition-colors cursor-pointer ${
              isSelected ? "bg-[#202c33]" : "hover:bg-[#202c33]/70"
            }`}
          >
            <div className="size-10 rounded-full bg-[#202c33] border border-[#2a3942] flex items-center justify-center text-slate-300 shrink-0">
              <Users className="size-5 text-slate-300" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold text-white leading-tight">all</div>
              <div className="text-[12px] text-[#8696a0] leading-tight mt-0.5 truncate">
                Mention all members in this chat
              </div>
            </div>
          </button>
        );
      })()}

      {/* 2. @me Option (Self-assignment) */}
      {showMe && (() => {
        const itemIdx = currentIndex++;
        const isSelected = selectedIndex === itemIdx;
        return (
          <button
            key="mention-me"
            ref={isSelected ? selectedItemRef : null}
            type="button"
            onClick={() => onSelect({ name: "me", isAll: false })}
            onMouseEnter={() => setSelectedIndex(itemIdx)}
            className={`w-full px-3 py-2.5 text-left flex items-center gap-3 rounded-xl transition-colors cursor-pointer ${
              isSelected ? "bg-[#202c33]" : "hover:bg-[#202c33]/70"
            }`}
          >
            <div className="size-10 rounded-full bg-linear-to-tr from-indigo-500 to-purple-600 border border-white/20 flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-xs">
              @
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold text-white leading-tight flex items-center gap-2">
                <span>me</span>
                <span className="text-[10px] font-bold text-indigo-300 bg-indigo-950/80 border border-indigo-700/60 px-1.5 py-0.2 rounded-full">
                  Self-Assign
                </span>
              </div>
              <div className="text-[12px] text-[#8696a0] leading-tight mt-0.5 truncate">
                Assign task or tag to myself
              </div>
            </div>
          </button>
        );
      })()}

      {/* 3. Individual Members (WhatsApp Web style with circular avatar and clean full name) */}
      {filteredMembers.map((m) => {
        const itemIdx = currentIndex++;
        const isSelected = selectedIndex === itemIdx;
        return (
          <button
            key={m.userId}
            ref={isSelected ? selectedItemRef : null}
            type="button"
            onClick={() => onSelect({ name: m.name, userId: m.userId })}
            onMouseEnter={() => setSelectedIndex(itemIdx)}
            className={`w-full px-3 py-2.5 text-left flex items-center gap-3 rounded-xl transition-colors cursor-pointer ${
              isSelected ? "bg-[#202c33]" : "hover:bg-[#202c33]/70"
            }`}
          >
            <div className="relative shrink-0">
              <div
                className={`size-10 rounded-full bg-linear-to-br ${getAvatarBg(
                  m.name
                )} text-white font-bold text-xs flex items-center justify-center border border-white/10 shadow-xs`}
              >
                {getInitials(m.name)}
              </div>
              <span
                className={`absolute bottom-0 right-0 size-3 rounded-full border-2 border-[#111b21] ${
                  m.isOnline ? "bg-emerald-500 ring-1 ring-emerald-400/40" : "bg-slate-500"
                }`}
                title={m.isOnline ? "Online" : "Offline"}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-medium text-white truncate leading-tight flex items-center gap-2">
                <span className="truncate">{m.name}</span>
                {m.isOnline ? (
                  <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-1.5 py-0.2 rounded-full shrink-0">
                    Online
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-slate-400 bg-slate-800/60 border border-slate-700/60 px-1.5 py-0.2 rounded-full shrink-0">
                    Offline
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#8696a0] truncate mt-0.5 flex items-center gap-1.5">
                {m.role === "ADMIN" ? (
                  <span className="text-indigo-400 font-semibold">Admin</span>
                ) : (
                  <span>{m.department || "Staff"}</span>
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
