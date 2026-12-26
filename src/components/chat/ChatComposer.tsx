import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Briefcase,
  Camera,
  CornerUpLeft,
  FileText,
  Image as ImageIcon,
  ListOrdered,
  Loader2,
  Paperclip,
  Send,
  UserPlus,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { AudioRecorder } from "./AudioRecorder";
import { ContactShareModal } from "./ContactShareModal";
import { JobCategoryDropdown } from "./JobCategoryDropdown";
import { MentionDropdown } from "./MentionDropdown";
import { TextFormatToolbar } from "./TextFormatToolbar";
import {
  JOB_CATEGORIES,
  type ChatAssignedJob,
  type ChatMessageAttachment,
  type ChatMessageMention,
  type ChatReplyTo,
  type JobCategoryItem,
  type StakeholderMember,
} from "./types";
import { useTextareaSelectionFormat } from "../../hooks/useTextareaSelectionFormat";
import { readChatFilesAsAttachments } from "../../utils/attachmentUtils";
import { resolveChatMessageTaskMeta } from "../../utils/chatFormatting";

export interface ChatComposerSendPayload {
  message: string;
  tag: string;
  jobCategory: string | null;
  attachments: ChatMessageAttachment[];
  mentions: ChatMessageMention[];
  assignedTo: ChatAssignedJob | null;
  replyTo: ChatReplyTo | null;
}

export interface ChatComposerHandle {
  attachFiles: (files: FileList | File[]) => Promise<void>;
  focus: () => void;
}

interface ChatComposerProps {
  members: StakeholderMember[];
  currentUserId?: string;
  userName: string;
  currentUserRole: string;
  replyingTo: ChatReplyTo | null;
  onCancelReply: () => void;
  sending: boolean;
  onSend: (payload: ChatComposerSendPayload) => Promise<void> | void;
}

export const ChatComposer = forwardRef<ChatComposerHandle, ChatComposerProps>(
  (
    {
      members,
      currentUserId,
      userName,
      currentUserRole,
      replyingTo,
      onCancelReply,
      sending,
      onSend,
    },
    ref
  ) => {
    const [inputText, setInputText] = useState("");
    const [selectedTag, setSelectedTag] = useState<string>("general");
    const [pendingAttachments, setPendingAttachments] = useState<ChatMessageAttachment[]>([]);
    const [isRecordingAudio, setIsRecordingAudio] = useState(false);
    const [showAttachMenu, setShowAttachMenu] = useState(false);
    const [showContactModal, setShowContactModal] = useState(false);

    // Mentions State
    const [mentionQuery, setMentionQuery] = useState<string | null>(null);
    const [mentionStartIndex, setMentionStartIndex] = useState<number>(-1);
    const [mentionSelectedIndex, setMentionSelectedIndex] = useState<number>(0);
    const [activeMentions, setActiveMentions] = useState<ChatMessageMention[]>([]);

    // Job Assignment State
    const [assignedJobMember, setAssignedJobMember] = useState<{
      userId?: string | null;
      name: string;
      role?: string;
    } | null>(null);
    const [showAssignDropdown, setShowAssignDropdown] = useState(false);

    // Job Category (/command) State
    const [jobCommandQuery, setJobCommandQuery] = useState<string | null>(null);
    const [jobCommandStartIndex, setJobCommandStartIndex] = useState<number>(-1);
    const [jobCommandSelectedIndex, setJobCommandSelectedIndex] = useState<number>(0);
    const [selectedJobCategory, setSelectedJobCategory] = useState<string | null>(null);

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const [textareaHeight, setTextareaHeight] = useState("26px");
    const fileInputRef = useRef<HTMLInputElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);

    const {
      selection: formatSelection,
      isManualOpen,
      toggleManualToolbar,
      syncSelection: syncFormatSelection,
      applyFormat: applyTextFormat,
      handleListNewline,
      clearSelection: clearFormatSelection,
    } = useTextareaSelectionFormat({
      textareaRef,
      value: inputText,
      setValue: setInputText,
      onAfterFormat: (nextVal) => {
        window.requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (!el) return;
          el.style.height = "24px";
          const calculatedH =
            nextVal.includes("\n") || el.scrollHeight > 28
              ? `${Math.min(el.scrollHeight, 120)}px`
              : "26px";
          setTextareaHeight(calculatedH);
          el.style.height = calculatedH;
        });
      },
    });

    const attachDroppedOrPickedFiles = useCallback(async (files: FileList | File[]) => {
      if (!files || files.length === 0) return;
      const { attachments, rejectedNames } = await readChatFilesAsAttachments(files);
      if (attachments.length > 0) {
        setPendingAttachments((prev) => [...prev, ...attachments]);
        toast.success(
          attachments.length === 1
            ? `Attached: ${attachments[0].name}`
            : `Attached ${attachments.length} files`
        );
      }
      if (rejectedNames.length > 0) {
        toast.error(`Skipped (${rejectedNames.join(", ")}) — max 15 MB per file`);
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        attachFiles: attachDroppedOrPickedFiles,
        focus: () => textareaRef.current?.focus(),
      }),
      [attachDroppedOrPickedFiles]
    );

    useEffect(() => {
      if (!replyingTo) return;
      const t = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(t);
    }, [replyingTo]);

    useEffect(() => {
      const handlePointerDown = (e: Event) => {
        const target = e.target as HTMLElement | null;
        if (!target?.closest("[data-attach-menu]") && !target?.closest("[data-attach-btn]")) {
          setShowAttachMenu(false);
        }
        if (!target?.closest("[data-assign-dropdown]")) {
          setShowAssignDropdown(false);
        }
      };
      document.addEventListener("pointerdown", handlePointerDown, true);
      return () => {
        document.removeEventListener("pointerdown", handlePointerDown, true);
      };
    }, []);

    const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.indexOf("image") !== -1) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) {
            const reader = new FileReader();
            reader.onload = (uploadEvent) => {
              const base64Url = uploadEvent.target?.result as string;
              setPendingAttachments((prev) => [
                ...prev,
                {
                  type: "image",
                  url: base64Url,
                  name: file.name || `Pasted-Image-${Date.now()}.png`,
                  size: file.size,
                  mimeType: file.type,
                },
              ]);
              toast.success("Image pasted from clipboard");
            };
            reader.readAsDataURL(file);
          }
          return;
        }
      }
    };

    const handleImageFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        void attachDroppedOrPickedFiles(files);
      }
      e.target.value = "";
      setShowAttachMenu(false);
    };

    const handleDocFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        void attachDroppedOrPickedFiles(files);
      }
      e.target.value = "";
      setShowAttachMenu(false);
    };

    const handleCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      const file = files[0];
      const reader = new FileReader();
      reader.onload = () => {
        setPendingAttachments((prev) => [
          ...prev,
          {
            type: "image",
            url: reader.result as string,
            name: file.name || `Camera-Photo-${Date.now()}.jpg`,
            size: file.size,
            mimeType: file.type || "image/jpeg",
          },
        ]);
        toast.success("Photo captured and attached to message");
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    };

    const handleSelectJobCategory = (cat: JobCategoryItem) => {
      if (jobCommandStartIndex === -1) return;
      const before = inputText.slice(0, jobCommandStartIndex);
      const cursorPos = textareaRef.current?.selectionStart || inputText.length;
      const after = inputText.slice(cursorPos);
      const tagStr = `${cat.tag} `;

      setInputText(before + tagStr + after);
      setSelectedJobCategory(cat.id);
      setJobCommandQuery(null);
      setJobCommandStartIndex(-1);

      window.setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const newCursor = before.length + tagStr.length;
          textareaRef.current.setSelectionRange(newCursor, newCursor);
          textareaRef.current.style.height = "24px";
          const calculatedH =
            textareaRef.current.value.includes("\n") || textareaRef.current.scrollHeight > 28
              ? `${Math.min(textareaRef.current.scrollHeight, 120)}px`
              : "26px";
          setTextareaHeight(calculatedH);
          textareaRef.current.style.height = calculatedH;
        }
      }, 0);
    };

    const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const val = e.target.value;
      const cursorPos = e.target.selectionStart;
      setInputText(val);

      e.target.style.height = "24px";
      const calculatedH =
        val.includes("\n") || e.target.scrollHeight > 28
          ? `${Math.min(e.target.scrollHeight, 120)}px`
          : "26px";
      setTextareaHeight(calculatedH);
      e.target.style.height = calculatedH;

      const textBeforeCursor = val.slice(0, cursorPos);

      // 1. Detect '@' for mentions
      const lastAtIndex = textBeforeCursor.lastIndexOf("@");
      if (lastAtIndex !== -1) {
        const charBeforeAt = lastAtIndex === 0 ? " " : textBeforeCursor[lastAtIndex - 1];
        if (/\s/.test(charBeforeAt)) {
          const query = textBeforeCursor.slice(lastAtIndex + 1);
          const cleanQ = query.toLowerCase().trim();
          if (query.length <= 35 && !/[\r\n.,!?:;]/.test(query)) {
            const hasMatchingOption =
              "all".includes(cleanQ) ||
              "me".includes(cleanQ) ||
              members.some(
                (m) =>
                  m.name.toLowerCase().includes(cleanQ) ||
                  m.department?.toLowerCase().includes(cleanQ)
              );
            if (hasMatchingOption) {
              setMentionQuery(query);
              setMentionStartIndex(lastAtIndex);
              setMentionSelectedIndex(0);
              setJobCommandQuery(null);
              setJobCommandStartIndex(-1);
              return;
            }
          }
        }
      }
      setMentionQuery(null);
      setMentionStartIndex(-1);

      // 2. Detect '/' for job category commands
      const lastSlashIndex = textBeforeCursor.lastIndexOf("/");
      if (lastSlashIndex !== -1) {
        const charBeforeSlash = lastSlashIndex === 0 ? " " : textBeforeCursor[lastSlashIndex - 1];
        if (/\s/.test(charBeforeSlash)) {
          const query = textBeforeCursor.slice(lastSlashIndex + 1);
          const cleanQ = query.toLowerCase().trim();
          if (query.length <= 25 && !/[\r\n.,!?:;]/.test(query)) {
            const hasMatch = JOB_CATEGORIES.some(
              (cat) =>
                cat.id.toLowerCase().includes(cleanQ) ||
                cat.label.toLowerCase().includes(cleanQ) ||
                cat.tag.toLowerCase().includes(cleanQ)
            );
            if (hasMatch) {
              setJobCommandQuery(query);
              setJobCommandStartIndex(lastSlashIndex);
              setJobCommandSelectedIndex(0);
              setMentionQuery(null);
              setMentionStartIndex(-1);
              return;
            }
          }
        }
      }
      setJobCommandQuery(null);
      setJobCommandStartIndex(-1);
    };

    const handleSelectMention = (mention: { name: string; userId?: string; isAll?: boolean }) => {
      if (mentionStartIndex === -1) return;

      const before = inputText.slice(0, mentionStartIndex);
      const cursorPos = textareaRef.current?.selectionStart || inputText.length;
      const after = inputText.slice(cursorPos);
      const mentionTag = `@${mention.name} `;

      setInputText(before + mentionTag + after);
      setActiveMentions((prev) => [
        ...prev.filter((m) => m.name !== mention.name),
        { name: mention.name, userId: mention.userId, isAll: mention.isAll },
      ]);

      if (mention.name === "me" || mention.name === "@me") {
        setAssignedJobMember({
          userId: String(currentUserId || ""),
          name: userName,
          role: currentUserRole,
        });
        toast.success("Task self-assigned (@me)");
      }

      setMentionQuery(null);
      setMentionStartIndex(-1);

      window.setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const newCursor = before.length + mentionTag.length;
          textareaRef.current.setSelectionRange(newCursor, newCursor);
          textareaRef.current.style.height = "24px";
          const calculatedH =
            textareaRef.current.value.includes("\n") || textareaRef.current.scrollHeight > 28
              ? `${Math.min(textareaRef.current.scrollHeight, 120)}px`
              : "26px";
          setTextareaHeight(calculatedH);
          textareaRef.current.style.height = calculatedH;
        }
      }, 0);
    };

    const submitCurrentMessage = (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const trimmed = inputText.trim();
      if ((!trimmed && pendingAttachments.length === 0) || sending) return;

      const { finalMentions, finalJobCategory, finalAssignedTo } =
        resolveChatMessageTaskMeta({
          text: trimmed,
          activeMentions,
          assignedJobMember,
          selectedJobCategory,
          members,
          currentUserId: String(currentUserId || ""),
          userName: userName || (currentUserRole === "ADMIN" ? "Administrator" : "Myself"),
          currentUserRole,
        });

      const payload: ChatComposerSendPayload = {
        message: trimmed,
        tag: selectedTag,
        jobCategory: finalJobCategory,
        attachments: [...pendingAttachments],
        mentions: finalMentions,
        assignedTo: finalAssignedTo,
        replyTo: replyingTo ? { ...replyingTo } : null,
      };

      setInputText("");
      setTextareaHeight("26px");
      setPendingAttachments([]);
      setActiveMentions([]);
      setAssignedJobMember(null);
      setSelectedJobCategory(null);
      setJobCommandQuery(null);
      setJobCommandStartIndex(-1);
      setSelectedTag("general");
      setShowAttachMenu(false);
      onCancelReply();
      clearFormatSelection();
      if (textareaRef.current) textareaRef.current.style.height = "26px";

      void onSend(payload);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (jobCommandQuery !== null) {
        const cleanQ = jobCommandQuery.toLowerCase().trim().replace(/^\//, "");
        const filteredCategories = JOB_CATEGORIES.filter((cat) => {
          if (!cleanQ) return true;
          return (
            cat.id.toLowerCase().includes(cleanQ) ||
            cat.label.toLowerCase().includes(cleanQ) ||
            cat.tag.toLowerCase().includes(cleanQ)
          );
        });

        if (filteredCategories.length > 0) {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setJobCommandSelectedIndex((prev) => (prev + 1) % filteredCategories.length);
            return;
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setJobCommandSelectedIndex(
              (prev) => (prev - 1 + filteredCategories.length) % filteredCategories.length
            );
            return;
          }
          if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            const chosen = filteredCategories[jobCommandSelectedIndex] || filteredCategories[0];
            if (chosen) {
              handleSelectJobCategory(chosen);
              return;
            }
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setJobCommandQuery(null);
            return;
          }
        } else {
          setJobCommandQuery(null);
        }
      }

      if (mentionQuery !== null) {
        const cleanQ = mentionQuery.toLowerCase().trim();
        const showAll = "all".includes(cleanQ) || cleanQ === "";
        const showMe = "me".includes(cleanQ) || cleanQ === "";
        const filtered = members.filter((m) =>
          cleanQ
            ? m.name.toLowerCase().includes(cleanQ) || m.department?.toLowerCase().includes(cleanQ)
            : true
        );
        const options: Array<{ name: string; userId?: string; isAll?: boolean }> = [];
        if (showAll) options.push({ name: "all", isAll: true });
        if (showMe) options.push({ name: "me", isAll: false });
        filtered.forEach((m) => options.push({ name: m.name, userId: m.userId }));

        if (options.length > 0) {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setMentionSelectedIndex((prev) => (prev + 1) % options.length);
            return;
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setMentionSelectedIndex((prev) => (prev - 1 + options.length) % options.length);
            return;
          }
          if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            const chosen = options[mentionSelectedIndex] || options[0];
            if (chosen) {
              handleSelectMention(chosen);
              return;
            }
          }
          if (e.key === "Escape") {
            e.preventDefault();
            setMentionQuery(null);
            return;
          }
        } else {
          setMentionQuery(null);
        }
      }

      if (e.key === "Escape" && replyingTo) {
        e.preventDefault();
        onCancelReply();
        return;
      }

      if (e.key === "Enter" && e.shiftKey) {
        if (handleListNewline()) {
          e.preventDefault();
        }
        return;
      }

      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitCurrentMessage();
      }
    };

    return (
      <>
        <input
          type="file"
          ref={imageInputRef}
          onChange={handleImageFileSelect}
          accept="image/*"
          multiple
          className="hidden"
        />
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleDocFileSelect}
          accept="*/*"
          multiple
          className="hidden"
        />
        <input
          type="file"
          ref={cameraInputRef}
          onChange={handleCameraCapture}
          accept="image/*"
          capture="environment"
          className="hidden"
        />

        {isRecordingAudio && (
          <div className="p-3.5 bg-white border-t border-slate-200/80 shrink-0 shadow-2xs">
            <AudioRecorder
              onRecordingComplete={(audio) => {
                setPendingAttachments((prev) => [
                  ...prev,
                  {
                    type: "audio",
                    url: audio.url,
                    duration: audio.duration,
                    size: audio.size,
                    name: audio.name,
                  },
                ]);
                setIsRecordingAudio(false);
                toast.success("Voice note recorded");
              }}
              onCancel={() => setIsRecordingAudio(false)}
            />
          </div>
        )}

        {replyingTo && !isRecordingAudio && (
          <div className="px-3 sm:px-6 pt-2 pb-1 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-3 animate-in slide-in-from-bottom-2 duration-150">
            <div className="flex items-center gap-2.5 min-w-0 flex-1 border-l-4 border-indigo-600 pl-2.5 py-1 bg-white rounded-r-xl shadow-2xs border border-slate-200/60">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600">
                  <CornerUpLeft className="size-3.5 shrink-0" />
                  <span className="truncate">Replying to {replyingTo.senderName || "Message"}</span>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {replyingTo.message ||
                    (replyingTo.hasAttachment
                      ? `[${replyingTo.attachmentType || "Attachment"}]`
                      : "Message")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0 transition-colors"
              title="Cancel reply (Esc)"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {!isRecordingAudio && (
          <form
            onSubmit={submitCurrentMessage}
            className="px-2.5 sm:px-6 py-2 sm:py-3 bg-white border-t border-slate-200/80 flex items-center gap-1.5 sm:gap-2.5 shrink-0 relative"
          >
            {formatSelection && (
              <TextFormatToolbar
                value={inputText}
                selection={formatSelection}
                allowEmptyCursor={isManualOpen}
                onApply={applyTextFormat}
                className="absolute bottom-full left-3 sm:left-6 mb-2"
              />
            )}

            {mentionQuery !== null && (
              <MentionDropdown
                query={mentionQuery}
                members={members}
                onSelect={handleSelectMention}
                onClose={() => setMentionQuery(null)}
                selectedIndex={mentionSelectedIndex}
                setSelectedIndex={setMentionSelectedIndex}
              />
            )}

            {jobCommandQuery !== null && (
              <JobCategoryDropdown
                query={jobCommandQuery}
                onSelect={handleSelectJobCategory}
                onClose={() => setJobCommandQuery(null)}
                selectedIndex={jobCommandSelectedIndex}
                setSelectedIndex={setJobCommandSelectedIndex}
              />
            )}

            {showAttachMenu && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-transparent cursor-default"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAttachMenu(false);
                  }}
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    setShowAttachMenu(false);
                  }}
                />
                <div
                  data-attach-menu
                  className="absolute bottom-full right-4 mb-3 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 flex flex-col gap-1 w-52 text-xs font-semibold text-slate-700 animate-in fade-in duration-150"
                >
                  <button
                    type="button"
                    onClick={() => {
                      imageInputRef.current?.click();
                      setShowAttachMenu(false);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                  >
                    <div className="size-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <ImageIcon className="size-4" />
                    </div>
                    <span>Upload Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      fileInputRef.current?.click();
                      setShowAttachMenu(false);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                  >
                    <div className="size-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                      <FileText className="size-4" />
                    </div>
                    <span>Upload File / Doc</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowContactModal(true);
                      setShowAttachMenu(false);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                  >
                    <div className="size-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                      <UserPlus className="size-4" />
                    </div>
                    <span>Share Contact</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAssignDropdown((prev) => !prev);
                      setShowAttachMenu(false);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                  >
                    <div className="size-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                      <Briefcase className="size-4" />
                    </div>
                    <span>Assign Job / Task</span>
                  </button>
                </div>
              </>
            )}

            {showAssignDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40 bg-transparent cursor-default"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAssignDropdown(false);
                  }}
                  onTouchStart={(e) => {
                    e.stopPropagation();
                    setShowAssignDropdown(false);
                  }}
                />
                <div
                  data-assign-dropdown
                  className="absolute bottom-full right-4 mb-3 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50 w-72 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between font-bold text-slate-800">
                    <span>Assign this Job / Task to:</span>
                    <button
                      type="button"
                      onClick={() => setShowAssignDropdown(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1">
                    {members.map((m) => (
                      <button
                        key={m.userId}
                        type="button"
                        onClick={() => {
                          setAssignedJobMember({ userId: m.userId, name: m.name, role: m.role });
                          setShowAssignDropdown(false);
                          toast.success(`Job will be assigned to ${m.name}`);
                        }}
                        className="w-full text-left p-2 rounded-xl hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-semibold truncate cursor-pointer flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                          <span
                            className={`size-2 rounded-full shrink-0 ${
                              m.isOnline ? "bg-emerald-500 ring-1 ring-emerald-300" : "bg-slate-300"
                            }`}
                          />
                          <span className="truncate">{m.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] text-slate-400">
                            {m.role === "ADMIN" ? "Admin" : m.department || "Staff"}
                          </span>
                          {m.isOnline ? (
                            <span className="text-[9px] text-emerald-600 font-bold bg-emerald-50 px-1 py-0.5 rounded border border-emerald-200">
                              Online
                            </span>
                          ) : (
                            <span className="text-[9px] text-slate-400 bg-slate-100 px-1 py-0.5 rounded">
                              Offline
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div
              className={`flex-1 min-w-0 bg-slate-100 focus-within:bg-white border border-slate-200 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/15 transition-colors duration-150 flex flex-col justify-center px-3 sm:px-4 max-h-48 overflow-y-auto ${
                pendingAttachments.length > 0 ||
                assignedJobMember ||
                inputText.includes("\n") ||
                parseInt(textareaHeight, 10) > 26
                  ? "py-1.5 min-h-[38px] sm:min-h-[42px] rounded-2xl"
                  : "h-[38px] sm:h-[42px] rounded-full"
              }`}
            >
              {(pendingAttachments.length > 0 || assignedJobMember) && (
                <div className="flex items-center gap-1.5 flex-wrap px-0.5 pt-0.5 pb-1 border-b border-slate-200/70 mb-1">
                  {assignedJobMember && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10.5px] font-semibold text-indigo-700">
                      <Briefcase className="size-3" />
                      <span>Assigned: {assignedJobMember.name}</span>
                      <button
                        type="button"
                        onClick={() => setAssignedJobMember(null)}
                        className="text-indigo-500 hover:text-rose-600 cursor-pointer"
                        aria-label="Clear assignee"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  )}
                  {pendingAttachments.map((att, i) => (
                    <div
                      key={i}
                      className="relative bg-white rounded-full border border-slate-200 py-0.5 px-2 flex items-center gap-1.5 text-xs shadow-2xs shrink-0"
                    >
                      {att.type === "image" && (
                        <img
                          src={att.url}
                          alt="preview"
                          className="size-4.5 rounded-full object-cover border border-slate-100"
                        />
                      )}
                      {att.type === "contact" && <UserPlus className="size-3 text-indigo-600" />}
                      {att.type === "file" && <FileText className="size-3 text-blue-600" />}
                      <span className="truncate max-w-[90px] sm:max-w-[120px] text-[10px] sm:text-[11px] font-semibold text-slate-800">
                        {att.name || att.type}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="p-0.5 text-slate-400 hover:text-rose-600 rounded-full cursor-pointer ml-0.5"
                        title="Remove attachment"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-1.5 w-full min-w-0">
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputText}
                  onChange={handleTextareaInput}
                  onKeyDown={handleKeyDown}
                  onSelect={syncFormatSelection}
                  onMouseUp={syncFormatSelection}
                  onKeyUp={syncFormatSelection}
                  onPaste={handlePaste}
                  placeholder="Type a message, @ to mention, / for job tag..."
                  className="chat-textarea flex-1 min-w-0 bg-transparent text-slate-900 font-medium caret-indigo-600 px-0 py-0 text-xs sm:text-sm font-sans leading-normal whitespace-pre-wrap break-words !border-none !outline-none !ring-0 !shadow-none focus:!border-none focus:!outline-none focus:!ring-0 focus:!shadow-none focus-visible:!ring-0 resize-none min-h-[20px] sm:min-h-[22px] max-h-28 placeholder:text-slate-400 placeholder:truncate"
                  style={{
                    height: textareaHeight,
                    border: "none",
                    outline: "none",
                    boxShadow: "none",
                  }}
                />
                <button
                  data-format-toggle
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={toggleManualToolbar}
                  title="Formatting, numbered & bulleted lists (Shift+Enter for new line)"
                  aria-label="Toggle text formatting options"
                  className={`size-6 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    isManualOpen
                      ? "bg-indigo-100 text-indigo-700"
                      : "text-slate-400 hover:text-indigo-600 hover:bg-slate-200/70"
                  }`}
                >
                  <ListOrdered className="size-3.5 sm:size-4" />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={(!inputText.trim() && pendingAttachments.length === 0) || sending}
              className={`size-9 sm:size-[42px] rounded-full font-bold text-xs flex items-center justify-center text-white transition-colors shadow-sm shrink-0 cursor-pointer ${
                (!inputText.trim() && pendingAttachments.length === 0) || sending
                  ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                  : "bg-indigo-600 hover:bg-indigo-700 active:scale-95"
              }`}
              title="Send to Group"
            >
              {sending ? (
                <Loader2 className="size-3.5 sm:size-4 animate-spin" />
              ) : (
                <Send className="size-3.5 sm:size-4 -ml-0.5" />
              )}
            </button>

            <button
              data-attach-btn
              type="button"
              onClick={() => setShowAttachMenu((prev) => !prev)}
              className={`size-9 sm:size-[42px] rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                showAttachMenu
                  ? "bg-indigo-50 border-indigo-300 text-indigo-600"
                  : "bg-slate-100 border-slate-200 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200"
              }`}
              title="Attach file, image, contact, or assign job"
            >
              <Paperclip className="size-4 sm:size-4.5" />
            </button>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="sm:hidden size-9 rounded-full border border-slate-200 bg-slate-100 text-indigo-600 hover:bg-indigo-50 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="Take photo with camera"
            >
              <Camera className="size-4" />
            </button>
          </form>
        )}

        {showContactModal && (
          <ContactShareModal
            isOpen={showContactModal}
            onClose={() => setShowContactModal(false)}
            members={members}
            onShareContact={(contact) => {
              setPendingAttachments((prev) => [
                ...prev,
                {
                  type: "contact",
                  url: "#",
                  name: contact.name,
                  contactData: contact,
                },
              ]);
            }}
          />
        )}
      </>
    );
  }
);

ChatComposer.displayName = "ChatComposer";
