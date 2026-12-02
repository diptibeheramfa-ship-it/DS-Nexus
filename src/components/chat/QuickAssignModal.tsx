import React, { useState } from "react";
import { X, Check, Search, Briefcase, User, Loader2 } from "lucide-react";
import type { StakeholderMember, ChatMessageItem } from "./types";
import { JOB_CATEGORIES } from "./types";
import api from "../../api/axios";
import toast from "react-hot-toast";

interface QuickAssignModalProps {
  isOpen: boolean;
  onClose: () => void;
  message: ChatMessageItem;
  members: StakeholderMember[];
  currentUserId: string;
  currentUserName?: string;
  currentUserRole?: string;
  onAssign?: (updated: ChatMessageItem) => void;
  onSaved?: (updated: ChatMessageItem) => void;
}

export const QuickAssignModal: React.FC<QuickAssignModalProps> = ({
  isOpen,
  onClose,
  message,
  members,
  currentUserId,
  currentUserName = "Administrator",
  currentUserRole = "EMPLOYEE",
  onAssign,
  onSaved,
}) => {
  const [selectedAssignee, setSelectedAssignee] = useState<{
    userId?: string | null;
    name: string;
    role?: string;
  } | null>(message.assignedTo || null);
  const [selectedCategory, setSelectedCategory] = useState<string>(message.jobCategory || "");
  const [searchQuery, setSearchQuery] = useState("");
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const filteredMembers = members.filter((m) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      m.name.toLowerCase().includes(q) ||
      m.department?.toLowerCase().includes(q) ||
      m.role.toLowerCase().includes(q)
    );
  });

  const handleSave = async () => {
    try {
      setSaving(true);
      const res = await api.patch(`/chat/messages/${message._id}/assign`, {
        assignedTo: selectedAssignee,
        jobCategory: selectedCategory || null,
      });

      if (res.data?.success) {
        if (selectedAssignee && selectedCategory) {
          toast.success(
            `Assigned to ${selectedAssignee.name} • Added to Dojo Pending! 🚨`,
            { duration: 4000 }
          );
        } else if (selectedAssignee) {
          toast.success(`Assigned to ${selectedAssignee.name}`);
        } else if (selectedCategory) {
          toast.success(`Tagged as /${selectedCategory}`);
        } else {
          toast.success("Tags updated");
        }
        if (onAssign) onAssign(res.data.message);
        if (onSaved) onSaved(res.data.message);
        onClose();
      } else {
        toast.error(res.data?.message || "Failed to update tags");
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to update tags";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200/90 w-full max-w-sm sm:max-w-md overflow-hidden flex flex-col">
        {/* Header - Crisp and Clean */}
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-800">Tag & Assign</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 space-y-3.5">
          {selectedAssignee && selectedCategory && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-center gap-2">
              <span className="text-base shrink-0">🚨</span>
              <span>
                <strong>Live Dojo Sync:</strong> This task will immediately enter the <strong>Pending</strong> column with High Priority alert!
              </span>
            </div>
          )}

          {/* 1. Job Type Tag */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
              <Briefcase className="size-3 text-indigo-600" />
              <span>Job Type Tag (Optional)</span>
            </label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {JOB_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setSelectedCategory((prev) => (prev === cat.id ? "" : cat.id))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200/80 border border-slate-200/60"
                    }`}
                  >
                    {cat.tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Person Tag */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
              <User className="size-3 text-indigo-600" />
              <span>Tag Person (Optional)</span>
            </label>

            {/* Quick @me self assign and search */}
            <div className="flex items-center gap-2 mb-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedAssignee((prev) =>
                    prev?.userId === currentUserId
                      ? null
                      : {
                          userId: currentUserId,
                          name: currentUserName || "Myself",
                          role: currentUserRole,
                        }
                  )
                }
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1 ${
                  selectedAssignee?.userId === currentUserId
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200/80"
                }`}
              >
                <span>@me</span>
                <span className="text-[10px] font-normal opacity-80">(Self)</span>
              </button>

              <div className="relative flex-1">
                <Search className="size-3 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search active employees..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 hover:bg-slate-100/70 focus:bg-white border border-slate-200/90 rounded-full pl-7 pr-3 py-1 text-xs focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
                />
              </div>
            </div>

            {/* Compact Member List */}
            <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 border border-slate-200/70 rounded-xl bg-slate-50/30">
              {filteredMembers.length === 0 ? (
                <div className="py-3 text-center text-slate-400 text-xs">No employees found</div>
              ) : (
                filteredMembers.map((m) => {
                  const isSelected = selectedAssignee?.userId === m.userId;
                  return (
                    <button
                      key={m.userId}
                      type="button"
                      onClick={() =>
                        setSelectedAssignee((prev) =>
                          prev?.userId === m.userId
                            ? null
                            : {
                                userId: m.userId,
                                name: m.name,
                                role: m.role,
                              }
                        )
                      }
                      className={`w-full px-3 py-1.5 text-left flex items-center justify-between text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-indigo-50/90 text-indigo-900 font-bold"
                          : "hover:bg-white text-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate mr-2">
                        <span
                          className={`size-2 rounded-full shrink-0 ${
                            m.isOnline ? "bg-emerald-500" : "bg-slate-300"
                          }`}
                        />
                        <span className="truncate">{m.name}</span>
                        <span className="text-[10px] text-slate-400">
                          {m.role === "ADMIN" ? "Admin" : m.department || "Staff"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {m.isOnline ? (
                          <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded-full border border-emerald-200/60">
                            Online
                          </span>
                        ) : (
                          <span className="text-[9px] text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded-full">
                            Offline
                          </span>
                        )}
                        {isSelected && <Check className="size-3.5 text-indigo-600" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer - Short & Crisp */}
        <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between bg-slate-50/60">
          <button
            type="button"
            onClick={() => {
              setSelectedAssignee(null);
              setSelectedCategory("");
            }}
            className="text-xs text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
          >
            Clear
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-200/80 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-1.5 rounded-full text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="size-3 animate-spin" /> : null}
              <span>Save</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
