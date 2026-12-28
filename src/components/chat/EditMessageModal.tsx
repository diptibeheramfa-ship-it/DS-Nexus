import React, { useState, useRef } from "react";
import { X, Check, Tag, UserCheck, AlertCircle, Loader2, Briefcase, ListOrdered } from "lucide-react";
import type { ChatMessageItem, StakeholderMember } from "./types";
import { DISCUSSION_TAGS, JOB_CATEGORIES, isWithinEditWindow } from "./types";
import { DiscussionTagIcon } from "../tasks/WorkTypeIcon";
import { TextFormatToolbar } from "./TextFormatToolbar";
import { useTextareaSelectionFormat } from "../../hooks/useTextareaSelectionFormat";
import api from "../../api/axios";
import toast from "react-hot-toast";

interface EditMessageModalProps {
  message: ChatMessageItem;
  members: StakeholderMember[];
  currentUserId: string;
  onSave: (updatedMessage: ChatMessageItem) => void;
  onOpenTagAssign?: (message: ChatMessageItem) => void;
  onClose: () => void;
}

export const EditMessageModal: React.FC<EditMessageModalProps> = ({
  message,
  members,
  currentUserId,
  onSave,
  onOpenTagAssign,
  onClose,
}) => {
  const matchedMember = message.assignedTo?.name
    ? members.find(
        (m) =>
          (message.assignedTo?.userId && String(m.userId) === String(message.assignedTo.userId)) ||
          m.name.toLowerCase().trim() === message.assignedTo!.name.toLowerCase().trim()
      )
    : undefined;

  const [text, setText] = useState(message.message);
  const [tag, setTag] = useState(message.tag || "general");
  const [selectedCategory, setSelectedCategory] = useState<string>(message.jobCategory || "");
  const [assignedUserId, setAssignedUserId] = useState<string>(
    matchedMember?.userId ||
      message.assignedTo?.userId ||
      (message.assignedTo?.name ? "custom" : "none")
  );
  const [saving, setSaving] = useState(false);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);

  const {
    selection: formatSelection,
    isManualOpen,
    toggleManualToolbar,
    syncSelection: syncFormatSelection,
    applyFormat: applyTextFormat,
    handleListNewline,
  } = useTextareaSelectionFormat({
    textareaRef: editTextareaRef,
    value: text,
    setValue: setText,
  });

  // Strict client-side verification as well
  const isSender = String(message.senderId) === String(currentUserId);
  const canEditWithinWindow = isWithinEditWindow(message.createdAt);

  if (!isSender || !canEditWithinWindow) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
        <div className="bg-white rounded-2xl p-6 max-w-sm w-full border border-slate-200 text-center shadow-xl">
          <AlertCircle className="size-10 text-rose-500 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-900">
            {!isSender ? "Editing Not Allowed" : "Edit Window Expired"}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {!isSender
              ? "You can only edit your own messages. Tag / Assign Task remains available all the time."
              : "Messages can only be edited within 30 minutes of sending, but Tag / Assign Task remains available all the time."}
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {onOpenTagAssign && !message.isOptimistic && (
              <button
                type="button"
                onClick={() => onOpenTagAssign(message)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                <UserCheck className="size-3.5" />
                <span>Tag / Assign Task</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isWithinEditWindow(message.createdAt)) {
      toast.error("Messages can only be edited within 30 minutes of sending.");
      return;
    }
    if (!text.trim() && (!message.attachments || message.attachments.length === 0)) {
      toast.error("Message content cannot be blank");
      return;
    }

    try {
      setSaving(true);

      let assignedToPayload = null;
      if (assignedUserId === "custom" && message.assignedTo?.name) {
        assignedToPayload = message.assignedTo;
      } else if (assignedUserId && assignedUserId !== "none") {
        const found = members.find((m) => m.userId === assignedUserId);
        if (found) {
          assignedToPayload = {
            userId: found.userId,
            name: found.name,
            role: found.role,
          };
        }
      }

      const res = await api.put(`/chat/messages/${message._id}`, {
        message: text.trim(),
        tag,
        jobCategory: selectedCategory || null,
        assignedTo: assignedToPayload,
      });

      if (res.data?.success && res.data?.message) {
        toast.success("Message updated successfully");
        onSave(res.data.message);
        onClose();
      }
    } catch (err: unknown) {
      console.error("Failed to edit message:", err);
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to edit message";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">Edit Message</h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200">
              Only You Can Edit
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-600">
                Message Text
              </label>
              <button
                data-format-toggle
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={toggleManualToolbar}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer transition-colors ${
                  isManualOpen
                    ? "bg-indigo-100 text-indigo-700"
                    : "text-slate-500 hover:text-indigo-700 hover:bg-slate-100"
                }`}
              >
                <ListOrdered className="size-3" />
                <span>Format / Lists</span>
              </button>
            </div>
            <div className="relative">
              {formatSelection && (
                <TextFormatToolbar
                  value={text}
                  selection={formatSelection}
                  allowEmptyCursor={isManualOpen}
                  onApply={applyTextFormat}
                  className="absolute bottom-full left-0 mb-1.5"
                />
              )}
              <textarea
                ref={editTextareaRef}
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && handleListNewline()) {
                    e.preventDefault();
                  }
                }}
                onSelect={syncFormatSelection}
                onMouseUp={syncFormatSelection}
                onKeyUp={syncFormatSelection}
                placeholder="Edit message..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 leading-relaxed resize-y"
                autoFocus
              />
            </div>
          </div>

          {/* Job Assignment */}
          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <UserCheck className="size-4 text-indigo-600" />
              <span>Assign Job / Task To:</span>
            </div>
            <p className="text-[11px] text-slate-500">
              Tag or delegate this job to an active employee or admin
            </p>
            <select
              value={assignedUserId}
              onChange={(e) => setAssignedUserId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="none">-- Unassigned (No specific person) --</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name} ({m.role === "ADMIN" ? "Admin" : m.department || "Staff"})
                </option>
              ))}
            </select>
          </div>

          {/* Job Type Tag */}
          <div>
            <label className="text-[11px] font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
              <Briefcase className="size-3.5 text-blue-600" />
              <span>Job Type Tag (Optional)</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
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

          {/* Topic Tag Selector */}
          <div>
            <label className="text-[11px] font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
              <Tag className="size-3 text-indigo-600" />
              <span>Topic Tag</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DISCUSSION_TAGS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTag(t.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                    tag === t.id
                      ? "ring-2 ring-indigo-500 " + t.color
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <DiscussionTagIcon tagId={t.id} className="size-3 shrink-0" />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md shadow-indigo-600/25 transition-all cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
              <span>Save Changes</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
