import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Search,
  Send,
  CheckCheck,
  Check,
  Smile,
  RefreshCw,
  Trash2,
  X,
  Building2,
  ChevronDown,
  Paperclip,
  Image as ImageIcon,
  FileText,
  UserPlus,
  Edit2,
  Briefcase,
  Loader2,
  Camera,
  UserCheck,
  CornerUpLeft,
  KanbanSquare,
  Maximize2,
  Download,
  ArrowUpRight,
  Copy,
  Pin,
  PinOff,
  Upload,
  ListOrdered,
  Ban,
} from "lucide-react";
import { DiscussionTagIcon } from "../components/tasks/WorkTypeIcon";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../../context/useAuth";
import toast from "react-hot-toast";
import { copyTextToClipboard } from "../utils/clipboardUtils";
import type {
  ChatMessageItem,
  ChatMessageAttachment,
  ChatMessageMention,
  StakeholderMember,
  JobCategoryItem,
  ChatReplyTo,
} from "../components/chat/types";
import {
  DISCUSSION_TAGS,
  JOB_CATEGORIES,
  isWithinEditWindow,
} from "../components/chat/types";
import { AudioRecorder } from "../components/chat/AudioRecorder";
import { AudioPlayer } from "../components/chat/AudioPlayer";
import { ContactCard } from "../components/chat/ContactCard";
import { ContactShareModal } from "../components/chat/ContactShareModal";
import { MentionDropdown } from "../components/chat/MentionDropdown";
import { EditMessageModal } from "../components/chat/EditMessageModal";
import { JobCategoryDropdown } from "../components/chat/JobCategoryDropdown";
import { QuickAssignModal } from "../components/chat/QuickAssignModal";
import ImagePreviewModal from "../components/chat/ImagePreviewModal";
import { TextFormatToolbar } from "../components/chat/TextFormatToolbar";
import { useTextareaSelectionFormat } from "../hooks/useTextareaSelectionFormat";
import { useDeletedMessageToast } from "../hooks/useDeletedMessageToast";
import {
  buildDeletedTombstoneMessage,
  computeUpdatedReactions,
  formatChatTime,
  getDeletedNoticeLabel,
  getMessageReceiptStatus,
  isStructuredMessageContent,
  renderFormattedChatText,
  resolveChatMessageTaskMeta,
} from "../utils/chatFormatting";
import { safeDownloadAttachment, readChatFilesAsAttachments } from "../utils/attachmentUtils";
import { getApiErrorMessage } from "../utils/errorUtils";

const Chat: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkMsgId = searchParams.get("msg");
  const handledDeepLinkRef = useRef<string | null>(null);
  const currentUserId = user?.userId || user?._id || user?.id;
  const currentUserRole = user?.role || "EMPLOYEE";

  // State
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [members, setMembers] = useState<StakeholderMember[]>([]);
  const [inputText, setInputText] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("general");
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // Attachments State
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

  // Image Lightbox Preview State
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);

  // Quick Tagging / Assigning Modal for any message
  const [taggingMessage, setTaggingMessage] = useState<ChatMessageItem | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // WhatsApp Quick Reactions State
  const [reactingMessageId, setReactingMessageId] = useState<string | null>(null);
  const WHATSAPP_QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

  // Message Actions / Editing State
  const [activeMenuMsgId, setActiveMenuMsgId] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessageItem | null>(null);

  // WhatsApp Reply State
  const [replyingTo, setReplyingTo] = useState<ChatReplyTo | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const initialScrollDoneRef = useRef(false);
  const dragDepthRef = useRef(0);
  const [showScrollDownBtn, setShowScrollDownBtn] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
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

  // Auto-scroll to bottom of conversation without fighting manual scroll-up
  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = messagesContainerRef.current;
    if (container && behavior === "auto") {
      container.scrollTop = container.scrollHeight;
      isNearBottomRef.current = true;
      setShowScrollDownBtn(false);
      return;
    }
    messagesEndRef.current?.scrollIntoView({ behavior, block: "end" });
  }, []);

  const handleThreadScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distFromBottom < 120;
    setShowScrollDownBtn(distFromBottom > 180);
  };

  // WhatsApp-Style Reply Handler
  const handleInitiateReply = (msg: ChatMessageItem) => {
    setReplyingTo({
      messageId: msg._id,
      senderName: msg.senderName,
      senderId: msg.senderId,
      message: msg.message,
      hasAttachment: Boolean(msg.attachments && msg.attachments.length > 0),
      attachmentType: msg.attachments?.[0]?.type || "",
    });
  };

  useEffect(() => {
    if (replyingTo) {
      const t = setTimeout(() => {
        textareaRef.current?.focus();
      }, 50);
      return () => clearTimeout(t);
    }
  }, [replyingTo]);

  // WhatsApp-Style Scroll & Highlight Original Message
  const scrollToMessage = (msgId?: string | null) => {
    if (!msgId) return;
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-indigo-500", "ring-offset-2", "transition-all", "duration-500");
      setTimeout(() => {
        el.classList.remove("ring-2", "ring-indigo-500", "ring-offset-2");
      }, 1500);
    }
  };

  // Notify live inside Chat thread when another stakeholder deletes a message
  useDeletedMessageToast({ messages, currentUserId, loading });

  // Fetch unified group chat messages and active stakeholders
  const fetchGroupChat = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await api.get("/chat/group");
      if (res.data?.success) {
        setMessages(res.data.messages || []);
        setMembers(res.data.members || []);
      }
    } catch (err: unknown) {
      console.error("Failed to load group chat:", err);
      if (!silent) toast.error("Unable to load team discussions");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/chat/group");
        if (!cancelled && res.data?.success) {
          setMessages(res.data.messages || []);
          setMembers(res.data.members || []);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          console.error("Failed to load group chat:", err);
          toast.error("Unable to load team discussions");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Fast polling loop: sync every 3 seconds for seamless real-time conversations
  useEffect(() => {
    const interval = setInterval(() => {
      fetchGroupChat(true);
    }, 3000);

    return () => clearInterval(interval);
  }, [fetchGroupChat]);

  // Scroll cleanly on initial load, or on new messages only if user is already near bottom
  useEffect(() => {
    if (deepLinkMsgId || messages.length === 0) return;
    if (!initialScrollDoneRef.current) {
      initialScrollDoneRef.current = true;
      const raf = window.requestAnimationFrame(() => {
        scrollToBottom("auto");
      });
      return () => window.cancelAnimationFrame(raf);
    }
    if (isNearBottomRef.current) {
      scrollToBottom("smooth");
    }
  }, [messages.length, deepLinkMsgId, scrollToBottom]);

  // Deep-link from push notification or WhatsApp heads-up toast (/chat?msg=<id>)
  useEffect(() => {
    if (!deepLinkMsgId || messages.length === 0) return;
    if (handledDeepLinkRef.current === deepLinkMsgId) return;

    handledDeepLinkRef.current = deepLinkMsgId;
    const timer = window.setTimeout(() => {
      scrollToMessage(deepLinkMsgId);
      setSearchParams({}, { replace: true });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [deepLinkMsgId, messages.length, setSearchParams]);

  // Clipboard Paste Handler: allows pasting images and text directly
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

  // Drag-and-Drop Handlers (Supports any document, image, or audio file)
  const handleDragEnter = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      void attachDroppedOrPickedFiles(files);
    }
  };

  // File Upload Handlers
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

  // Send message handler
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = inputText.trim();
    if ((!trimmed && pendingAttachments.length === 0) || sending) return;

    const tempId = `temp_${Date.now()}`;

    const { finalMentions, finalJobCategory, finalAssignedTo } =
      resolveChatMessageTaskMeta({
        text: trimmed,
        activeMentions,
        assignedJobMember,
        selectedJobCategory,
        members,
        currentUserId: String(currentUserId || ""),
        userName: user?.name || (currentUserRole === "ADMIN" ? "Administrator" : "Myself"),
        currentUserRole,
      });

    const replyPayload = replyingTo ? { ...replyingTo } : null;

    const optimisticMsg: ChatMessageItem = {
      _id: tempId,
      senderId: String(currentUserId),
      senderName: user?.name || (currentUserRole === "ADMIN" ? "Administrator" : "You"),
      senderRole: currentUserRole === "ADMIN" ? "ADMIN" : "EMPLOYEE",
      senderEmail: user?.email,
      senderDepartment: "General",
      conversationId: "ds_nexus_team_group",
      channel: "general",
      recipientId: null,
      message: trimmed,
      tag: selectedTag,
      jobCategory: finalJobCategory,
      attachments: [...pendingAttachments],
      mentions: finalMentions,
      assignedTo: finalAssignedTo,
      replyTo: replyPayload,
      readBy: [{ userId: String(currentUserId), readAt: new Date().toISOString() }],
      createdAt: new Date().toISOString(),
      isOptimistic: true,
    };

    // Optimistic append
    setMessages((prev) => [...prev, optimisticMsg]);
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
    setReplyingTo(null);
    clearFormatSelection();
    if (textareaRef.current) textareaRef.current.style.height = "26px";
    setTimeout(() => scrollToBottom("smooth"), 50);

    try {
      setSending(true);
      const res = await api.post("/chat/send", {
        conversationId: "ds_nexus_team_group",
        channel: "general",
        message: trimmed,
        tag: selectedTag,
        jobCategory: finalJobCategory,
        attachments: optimisticMsg.attachments,
        mentions: finalMentions,
        assignedTo: finalAssignedTo,
        replyTo: replyPayload,
      });

      if (res.data?.success && res.data?.message) {
        setMessages((prev) =>
          prev.map((m) => (m._id === tempId ? res.data.message : m))
        );
        window.dispatchEvent(new CustomEvent("ADMIN_REMINDER_REFRESH"));
        if (res.data.message.assignedTo?.name) {
          window.dispatchEvent(new CustomEvent("DOJO_TASKS_REFRESH"));
        }
      }
    } catch (err: unknown) {
      console.error("Failed to send message:", err);
      toast.error(getApiErrorMessage(err, "Failed to send message"));
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
    } finally {
      setSending(false);
    }
  };

  // Delete message handler (Sender or Admin within 30 minutes)
  const handleDeleteMessage = async (msg: ChatMessageItem) => {
    if (!isWithinEditWindow(msg.createdAt)) {
      toast.error("Messages can only be deleted within 30 minutes of sending.");
      return;
    }
    if (!confirm("Are you sure you want to delete this message?")) return;
    try {
      const res = await api.delete(`/chat/messages/${msg._id}`);
      const deletedDoc: ChatMessageItem | undefined = res.data?.deletedMessage;
      setMessages((prev) =>
        prev.map((m) =>
          m._id === msg._id
            ? deletedDoc || buildDeletedTombstoneMessage(m, currentUserId, user?.name || m.senderName)
            : m
        )
      );
      setActiveMenuMsgId(null);
      window.dispatchEvent(new CustomEvent("DOJO_TASKS_REFRESH"));
      toast.success("You deleted this message");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to delete message"));
    }
  };

  // WhatsApp Quick Reactions Handler
  const handleReact = async (messageId: string, emoji: string) => {
    try {
      // Optimistic reaction update
      setMessages((prev) =>
        prev.map((msg) =>
          msg._id !== messageId
            ? msg
            : {
                ...msg,
                reactions: computeUpdatedReactions(
                  msg.reactions,
                  currentUserId,
                  user?.name || "You",
                  emoji
                ),
              }
        )
      );

      await api.post(`/chat/messages/${messageId}/react`, { emoji });
    } catch (err: unknown) {
      console.error("Failed to react to message:", err);
      toast.error("Failed to update reaction");
      fetchGroupChat(true);
    }
  };

  // Pin / Unpin a chat message
  const handleTogglePin = async (targetMsg: ChatMessageItem) => {
    const nextPinned = !targetMsg.isPinned;
    setMessages((prev) =>
      prev.map((msg) =>
        msg._id === targetMsg._id
          ? {
            ...msg,
            isPinned: nextPinned,
            pinnedAt: nextPinned ? new Date().toISOString() : null,
            pinnedByName: nextPinned ? user?.name || "You" : "",
          }
          : msg
      )
    );
    if (nextPinned) setPinnedIndex(0);

    try {
      const res = await api.patch(`/chat/messages/${targetMsg._id}/pin`);
      if (res.data?.success && res.data?.message) {
        setMessages((prev) =>
          prev.map((msg) => (msg._id === targetMsg._id ? { ...msg, ...res.data.message } : msg))
        );
      }
      toast.success(nextPinned ? "Message pinned" : "Message unpinned");
    } catch (err: unknown) {
      console.error("Failed to toggle pin:", err);
      toast.error("Failed to update pin status");
      fetchGroupChat(true);
    }
  };

  // Close menus, reaction popups, and dropdowns on outside click or pointerdown
  useEffect(() => {
    const handleGlobalPointerDown = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-message-menu]")) {
        setActiveMenuMsgId(null);
      }
      if (!target?.closest("[data-reactions-bar]")) {
        setReactingMessageId(null);
      }
      if (!target?.closest("[data-attach-menu]") && !target?.closest("[data-attach-btn]")) {
        setShowAttachMenu(false);
      }
      if (!target?.closest("[data-assign-dropdown]")) {
        setShowAssignDropdown(false);
      }
    };

    document.addEventListener("pointerdown", handleGlobalPointerDown, true);
    window.addEventListener("click", handleGlobalPointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleGlobalPointerDown, true);
      window.removeEventListener("click", handleGlobalPointerDown);
    };
  }, []);

  // Camera Capture for Mobile Devices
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

  // Select Job Category from / dropdown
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

    setTimeout(() => {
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

  // Typing & @ Mentions & / Job Category detection
  const handleTextareaInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart;
    setInputText(val);

    e.target.style.height = "24px";
    const calculatedH = val.includes("\n") || e.target.scrollHeight > 28 ? `${Math.min(e.target.scrollHeight, 120)}px` : "26px";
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
        // Allow up to 35 characters without line breaks or punctuation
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

  // Select Mention from dropdown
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

    // Handle @me self-assignment
    if (mention.name === "me" || mention.name === "@me") {
      setAssignedJobMember({
        userId: String(currentUserId),
        name: user?.name || (currentUserRole === "ADMIN" ? "Administrator" : "Myself"),
        role: currentUserRole,
      });
      toast.success("Task self-assigned (@me)");
    }

    setMentionQuery(null);
    setMentionStartIndex(-1);

    setTimeout(() => {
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

  // Keyboard navigation & Enter to send
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // 1. Job Command dropdown key navigation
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
          const chosen =
            filteredCategories[jobCommandSelectedIndex] || filteredCategories[0];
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

    // 2. Mention dropdown key navigation
    if (mentionQuery !== null) {
      const cleanQ = mentionQuery.toLowerCase().trim();
      const showAll = "all".includes(cleanQ) || cleanQ === "";
      const showMe = "me".includes(cleanQ) || cleanQ === "";
      const filtered = members.filter((m) =>
        cleanQ ? m.name.toLowerCase().includes(cleanQ) || m.department?.toLowerCase().includes(cleanQ) : true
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

    // Pressing Enter (without Shift) sends the message immediately
    if (e.key === "Escape") {
      if (replyingTo) {
        e.preventDefault();
        setReplyingTo(null);
        return;
      }
    }

    if (e.key === "Enter" && e.shiftKey) {
      if (handleListNewline()) {
        e.preventDefault();
      }
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Render message text with WhatsApp formatting, @mentions, and /jobCategory highlights
  const renderMessageContent = (
    content: string,
    msgMentions?: ChatMessageMention[],
    isMe?: boolean
  ) =>
    renderFormattedChatText(content, {
      mentions: msgMentions,
      members,
      isMe,
      variant: "page",
    });

  const onlineCount = useMemo(() => {
    return members.filter((m) => m.isOnline).length;
  }, [members]);

  // Filter messages by search query
  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const q = searchQuery.toLowerCase().trim();
    return messages.filter((m) => {
      const matchMsg = m.message?.toLowerCase().includes(q);
      const matchSender = m.senderName?.toLowerCase().includes(q);
      const matchDept = m.senderDepartment?.toLowerCase().includes(q);
      const matchAssigned = m.assignedTo?.name?.toLowerCase().includes(q);
      const matchCategory = m.jobCategory?.toLowerCase().includes(q);
      return matchMsg || matchSender || matchDept || matchAssigned || matchCategory;
    });
  }, [messages, searchQuery]);

  // Group filtered messages by date
  const groupedMessages = useMemo(() => {
    const groups: { [dateStr: string]: ChatMessageItem[] } = {};
    filteredMessages.forEach((msg) => {
      const d = new Date(msg.createdAt);
      const dateKey = d.toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(msg);
    });
    return groups;
  }, [filteredMessages]);

  const pinnedMessages = useMemo(() => {
    return messages
      .filter((m) => m.isPinned && !m.isDeleted)
      .sort(
        (a, b) =>
          new Date(b.pinnedAt || b.createdAt).getTime() -
          new Date(a.pinnedAt || a.createdAt).getTime()
      );
  }, [messages]);

  const safePinnedIndex =
    pinnedMessages.length > 0 ? Math.min(pinnedIndex, pinnedMessages.length - 1) : 0;
  const activePinnedMsg = pinnedMessages[safePinnedIndex] || null;

  const formatMsgTime = formatChatTime;

  const getInitials = (name: string) => {
    const parts = name.split(" ").filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (name[0] || "U").toUpperCase();
  };

  // WhatsApp-style Delivery & Read Receipts
  const renderReceipt = (m: ChatMessageItem) => {
    const status = getMessageReceiptStatus(m, members, currentUserId);
    if (status === "optimistic") {
      return (
        <span title="Sending...">
          <Check className="size-3 text-purple-500/70" />
        </span>
      );
    }
    if (status === "read") {
      return (
        <span title="Read by all participants">
          <CheckCheck className="size-3.5 text-sky-600" />
        </span>
      );
    }
    if (status === "delivered") {
      return (
        <span title="Delivered (all members online)">
          <CheckCheck className="size-3.5 text-purple-700/70" />
        </span>
      );
    }
    return (
      <span title="Sent (some members offline)">
        <Check className="size-3 text-purple-700/70" />
      </span>
    );
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="w-full flex-1 min-h-0 flex flex-col bg-slate-50/70 rounded-3xl shadow-sm border border-slate-200/80 overflow-hidden relative backdrop-blur-md"
    >
      {/* Drag & Drop Any-Document Overlay */}
      {isDraggingFile && (
        <div className="absolute inset-0 z-50 bg-indigo-600/15 backdrop-blur-xs border-2 border-dashed border-indigo-500 rounded-3xl flex flex-col items-center justify-center gap-2 pointer-events-none">
          <div className="w-14 h-14 rounded-2xl bg-white shadow-lg flex items-center justify-center text-indigo-600">
            <Upload className="size-7" />
          </div>
          <p className="text-sm font-bold text-indigo-950 bg-white/90 px-4 py-1.5 rounded-full shadow-xs">
            Drop any document, image, or file to attach
          </p>
        </div>
      )}

      {/* Hidden File Inputs */}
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

      {/* 1. Apple-Inspired Frosted Header */}
      <div className="px-3 sm:px-6 py-2.5 sm:py-3.5 bg-white/85 backdrop-blur-xl border-b border-slate-200/60 shrink-0 sticky top-0 z-20 shadow-2xs">
        {/* Mobile View (< sm): Responsive & Center Placed */}
        {!mobileSearchOpen ? (
          <div className="flex sm:hidden items-center justify-between w-full min-h-[44px]">
            {/* Left Balance / Logo icon */}
            <div className="size-8.5 rounded-xl bg-linear-to-tr from-indigo-600 via-indigo-700 to-blue-600 text-white flex items-center justify-center shadow-xs shrink-0 ring-1 ring-white/30">
              <Building2 className="size-4" />
            </div>

            {/* Center Placed Title & Online Status */}
            <div className="flex-1 min-w-0 flex flex-col items-center justify-center text-center px-2">
              <h1 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight truncate max-w-[210px] xs:max-w-[260px] leading-tight">
                DS Nexus Stakeholder Discussion
              </h1>
              <div className="flex items-center justify-center gap-1.5 mt-0.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.2 rounded-full text-[9.5px] font-semibold bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 shadow-2xs">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  {onlineCount} Online
                </span>
                <span className="text-[9.5px] text-slate-400 font-medium">
                  • {members.length} members
                </span>
              </div>
            </div>

            {/* Right Action: Task Board Quick Link & Search Toggle Button */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate("/tasks")}
                className="size-8.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 flex items-center justify-center transition-all cursor-pointer shadow-2xs border border-indigo-200"
                title="Open Dojo"
              >
                <KanbanSquare className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                className="size-8.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-all cursor-pointer shadow-2xs active:scale-95"
                title="Search messages"
              >
                <Search className="size-3.5 text-slate-500" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex sm:hidden items-center gap-2 w-full min-h-[44px] animate-in fade-in duration-150">
            <div className="relative flex-1 flex items-center bg-slate-100/90 focus-within:bg-white rounded-full px-3 py-1.5 border border-slate-200 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400 shadow-2xs">
              <Search className="size-3.5 text-slate-400 mr-2 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Search messages..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none border-none p-0 min-w-0 font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer shrink-0"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setSearchQuery("");
              }}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 px-2 py-1 cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Desktop / Tablet View (sm:flex) */}
        <div className="hidden sm:flex items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-11 rounded-2xl bg-linear-to-tr from-indigo-600 via-indigo-700 to-blue-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/25 ring-1 ring-white/30 shrink-0">
              <Building2 className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                  DS Nexus Stakeholder Discussion
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 shadow-2xs">
                  <span className="size-2 rounded-full bg-emerald-500 animate-pulse ring-2 ring-emerald-400/30" />
                  {onlineCount} Online
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                Official company-wide collaboration hub for administrators and employees • All media supported
              </p>
            </div>
          </div>

          {/* In-chat Apple Spotlight Search Input & Task Board Link */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate("/tasks")}
              className="px-3 py-1.5 rounded-full text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
              title="Open Dojo"
            >
              <KanbanSquare className="size-3.5" />
              <span>Dojo</span>
            </button>
            <div className="relative flex items-center bg-slate-100/90 hover:bg-slate-200/60 focus-within:bg-white rounded-full px-3.5 py-1.5 border border-slate-200/80 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400 transition-all text-xs w-44 sm:w-60 shadow-2xs">
              <Search className="size-3.5 text-slate-400 mr-1.5 shrink-0" />
              <input
                type="text"
                placeholder="Search messages..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none border-none p-0 min-w-0 font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer shrink-0"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
            <span className="hidden md:inline-block text-[11px] text-slate-400 font-medium whitespace-nowrap">
              {filteredMessages.length} msgs
            </span>
          </div>
        </div>
      </div>

      {/* Pinned Message Banner (WhatsApp Style) */}
      {activePinnedMsg && (
        <div
          onClick={() => scrollToMessage(activePinnedMsg._id)}
          className="px-3 sm:px-5 py-2 bg-white/95 backdrop-blur-md border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0 cursor-pointer hover:bg-amber-50/40 transition-colors z-10"
          title="Click to jump to pinned message"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1 border-l-[3px] border-amber-500 pl-2.5">
            <Pin className="size-3.5 text-amber-600 rotate-45 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-amber-700 leading-tight">
                <span>Pinned Message</span>
                {pinnedMessages.length > 1 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[9.5px] font-mono">
                    {safePinnedIndex + 1}/{pinnedMessages.length}
                  </span>
                )}
                <span className="text-slate-400 font-medium truncate">
                  • {activePinnedMsg.senderName}
                </span>
              </div>
              <p className="text-xs text-slate-700 truncate mt-0.5 leading-snug">
                {activePinnedMsg.message ||
                  (activePinnedMsg.attachments?.[0]?.type
                    ? `[${activePinnedMsg.attachments[0].type}]`
                    : "Pinned item")}
              </p>
            </div>
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {pinnedMessages.length > 1 && (
              <button
                type="button"
                onClick={() => setPinnedIndex((prev) => (prev + 1) % pinnedMessages.length)}
                className="px-2 py-1 rounded-lg text-[10.5px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Next pinned message"
              >
                Next
              </button>
            )}
            <button
              type="button"
              onClick={() => handleTogglePin(activePinnedMsg)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
              title="Unpin message"
            >
              <PinOff className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Main Message Thread Feed (Light WhatsApp-Style Canvas) */}
      <div
        ref={messagesContainerRef}
        onScroll={handleThreadScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-4 lg:px-5 py-3 sm:py-4 space-y-3 sm:space-y-4 whatsapp-light-canvas relative"
      >

        {loading && messages.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
            <RefreshCw className="size-6 animate-spin text-indigo-600" />
            <span>Loading team discussions...</span>
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
            <span>
              {searchQuery
                ? "No messages match your search query."
                : "No messages yet in the group. Start the discussion below!"}
            </span>
          </div>
        ) : (
          Object.entries(groupedMessages).map(([dateStr, msgs]) => (
            <div key={dateStr} className="space-y-4">
              <div className="flex justify-center my-4">
                <span className="bg-white/95 text-slate-600 border border-black/5 text-[11px] font-semibold tracking-wider uppercase px-4 py-1.5 rounded-full shadow-2xs">
                  {dateStr}
                </span>
              </div>

              {msgs.map((m) => {
                const isMe = String(m.senderId) === String(currentUserId);
                const tagConfig = DISCUSSION_TAGS.find((t) => t.id === m.tag);
                const msgIndex = filteredMessages.findIndex((item) => item._id === m._id);
                const isNearBottom = msgIndex === -1 || msgIndex >= Math.max(0, filteredMessages.length - 4);
                const isLast = filteredMessages[filteredMessages.length - 1]?._id === m._id;
                const openUpwards = msgIndex >= 2 && (isNearBottom || isLast);

                return (
                  <div
                    key={m._id}
                    className={`flex items-end gap-1.5 ${isMe ? "justify-end" : "justify-start"} group relative`}
                  >
                    {/* Compact Sender Avatar for Incoming Messages */}
                    {!isMe && (
                      <div
                        title={`${m.senderName} (${m.senderRole === "ADMIN" ? "Admin" : m.senderDepartment || "Team"})`}
                        className="size-7 rounded-full bg-linear-to-tr from-indigo-100 to-blue-100 text-indigo-700 font-bold text-[10px] flex items-center justify-center shrink-0 border border-indigo-200/60 shadow-2xs mb-0.5 select-none"
                      >
                        {getInitials(m.senderName)}
                      </div>
                    )}

                    <div
                      id={`msg-${m._id}`}
                      onDoubleClick={m.isDeleted ? undefined : () => handleInitiateReply(m)}
                      onContextMenu={
                        m.isDeleted
                          ? undefined
                          : (e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setReactingMessageId(m._id);
                          }
                      }
                      onTouchStart={
                        m.isDeleted
                          ? undefined
                          : () => {
                            if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                            longPressTimerRef.current = setTimeout(() => {
                              if (typeof navigator !== "undefined" && navigator.vibrate) {
                                navigator.vibrate(30);
                              }
                              setReactingMessageId(m._id);
                            }, 400);
                          }
                      }
                      onTouchEnd={() => {
                        if (longPressTimerRef.current) {
                          clearTimeout(longPressTimerRef.current);
                          longPressTimerRef.current = null;
                        }
                      }}
                      onTouchMove={() => {
                        if (longPressTimerRef.current) {
                          clearTimeout(longPressTimerRef.current);
                          longPressTimerRef.current = null;
                        }
                      }}
                      className={`relative min-w-0 ${m.isDeleted ? "pl-3 pr-3 py-1.5" : "pl-3 pr-8.5 pt-1.5"
                        } min-w-[96px] ${!m.isDeleted && m.reactions && m.reactions.length > 0 ? "pb-2.5" : "pb-1"
                        } rounded-2xl max-w-[88%] sm:max-w-[78%] md:max-w-[72%] transition-all shadow-xs ${isMe
                          ? "bg-purple-100/95 text-slate-900 border border-purple-200/90 rounded-tr-xs shadow-purple-900/5"
                          : "bg-slate-200/75 text-slate-900 border border-slate-300/70 rounded-tl-xs shadow-slate-900/5"
                        }`}
                    >
                      {m.isDeleted ? (
                        <div className="flex items-center justify-between gap-3 py-0.5 select-none">
                          <div className="flex items-center gap-1.5 text-[12.5px] sm:text-[13px] italic text-slate-500">
                            <Ban className="size-3.5 shrink-0 text-slate-400" />
                            <span>{getDeletedNoticeLabel(m, currentUserId)}</span>
                          </div>
                          <span
                            className={`font-mono text-[10px] shrink-0 ${isMe ? "text-purple-800/70" : "text-slate-500"
                              }`}
                          >
                            {formatMsgTime(m.createdAt)}
                          </span>
                        </div>
                      ) : (
                        <>
                          {/* Floating WhatsApp Quick Reaction Bar on Long Press */}
                          {reactingMessageId === m._id && (
                            <>
                              {/* Transparent Backdrop to close on click outside */}
                              <div
                                className="fixed inset-0 z-40 bg-transparent cursor-default"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReactingMessageId(null);
                                }}
                                onTouchStart={(e) => {
                                  e.stopPropagation();
                                  setReactingMessageId(null);
                                }}
                              />
                              <div
                                data-reactions-bar
                                onClick={(e) => e.stopPropagation()}
                                style={{ backgroundColor: "#ffffff", opacity: 1 }}
                                className={`absolute -top-11 ${isMe ? "right-1" : "left-1"
                                  } z-50 bg-white border border-slate-200 shadow-xl rounded-full px-2 py-1 flex items-center gap-1.5 animate-in zoom-in-95 duration-150 select-none opacity-100`}
                              >
                                {WHATSAPP_QUICK_REACTIONS.map((emoji) => {
                                  const hasReacted = m.reactions?.some(
                                    (r) => String(r.userId) === String(currentUserId) && r.emoji === emoji
                                  );
                                  return (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleReact(m._id, emoji);
                                        setReactingMessageId(null);
                                      }}
                                      className={`text-lg p-1 hover:scale-130 active:scale-95 transition-transform cursor-pointer rounded-full ${hasReacted ? "bg-indigo-100 ring-1 ring-indigo-400" : "hover:bg-slate-100"
                                        }`}
                                    >
                                      {emoji}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                          {/* Incoming Sender Name - Clean Minimal Line */}
                          {!isMe && (
                            <div className="flex items-center gap-1.5 mb-0.5 leading-tight flex-wrap">
                              <span
                                className={`text-[11.5px] font-bold text-left ${m.senderRole === "ADMIN" ? "text-indigo-700" : "text-slate-900"
                                  }`}
                              >
                                {m.senderName}
                              </span>

                              {m.senderRole === "ADMIN" ? (
                                <span className="text-[10px] font-medium text-indigo-600/80">
                                  • Admin
                                </span>
                              ) : (
                                m.senderDepartment && (
                                  <span className="text-[10px] text-slate-500">
                                    • {m.senderDepartment}
                                  </span>
                                )
                              )}

                              {m.tag && m.tag !== "general" && tagConfig && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600">
                                  <DiscussionTagIcon tagId={m.tag} className="size-2.5 shrink-0" />
                                  <span>{tagConfig.label}</span>
                                </span>
                              )}
                            </div>
                          )}

                          {/* Outgoing Topic Tag if present */}
                          {isMe && m.tag && m.tag !== "general" && tagConfig && (
                            <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-purple-800/80">
                              <DiscussionTagIcon tagId={m.tag} className="size-2.5 shrink-0" />
                              <span>{tagConfig.label}</span>
                            </div>
                          )}

                          {/* Quiet Metadata Strip: Only show info NOT already typed inline + single Dojo link */}
                          {(() => {
                            const msgLower = (m.message || "").toLowerCase();
                            const hasInlineAssignee =
                              Boolean(m.assignedTo?.name) &&
                              (/@(?:me|all|everyone)\b/i.test(msgLower) ||
                                msgLower.includes(`@${m.assignedTo!.name.trim().toLowerCase()}`));
                            const hasInlineCategory =
                              Boolean(m.jobCategory) &&
                              msgLower.includes(`/${m.jobCategory!.toLowerCase()}`);

                            const showAssignee = Boolean(m.assignedTo?.name) && !hasInlineAssignee;
                            const showCategory = Boolean(m.jobCategory) && !hasInlineCategory;
                            const showDojo = Boolean(m.assignedTo?.name);

                            if (!showAssignee && !showCategory && !showDojo) return null;

                            return (
                              <div className="flex items-center gap-2 flex-wrap mb-0.5 text-[10.5px] leading-tight">
                                {showAssignee && (
                                  <span
                                    className={`font-semibold ${isMe ? "text-purple-800" : "text-slate-600"
                                      }`}
                                  >
                                    → {m.assignedTo!.name}
                                  </span>
                                )}
                                {showCategory && (
                                  <span
                                    className={`font-mono font-bold ${isMe ? "text-purple-700" : "text-sky-700"
                                      }`}
                                  >
                                    /{m.jobCategory}
                                  </span>
                                )}
                                {showDojo && (
                                  <button
                                    type="button"
                                    onClick={() => navigate("/tasks")}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded-md text-[10px] font-bold cursor-pointer transition-colors ${isMe
                                      ? "bg-white/75 text-purple-700 hover:bg-white border border-purple-200/80"
                                      : "bg-white/80 text-indigo-700 hover:bg-white border border-slate-300/70"
                                      }`}
                                    title="View on Dojo"
                                  >
                                    <KanbanSquare className="size-2.5" />
                                    <span>Dojo</span>
                                    <ArrowUpRight className="size-2.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })()}

                          {/* Attachments rendering */}
                          {m.attachments && m.attachments.length > 0 && (
                            <div className="space-y-1.5 mb-1.5">
                              {m.attachments.map((att, i) => {
                                if (att.type === "image") {
                                  return (
                                    <button
                                      type="button"
                                      key={i}
                                      onClick={() =>
                                        setPreviewImage({
                                          url: att.url,
                                          name: att.name || "Attached Image",
                                        })
                                      }
                                      className="group relative block rounded-lg overflow-hidden border border-white/20 max-w-full cursor-pointer transition-all hover:scale-[1.01] active:scale-[0.99] text-left"
                                      title="Click to view image in full screen"
                                    >
                                      <img
                                        src={att.url}
                                        alt={att.name || "Attached Image"}
                                        className="max-h-52 w-auto object-cover rounded-lg group-hover:brightness-95 transition-all"
                                      />
                                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors pointer-events-none opacity-0 group-hover:opacity-100">
                                        <span className="p-1.5 rounded-full bg-slate-900/80 text-white shadow-lg backdrop-blur-xs">
                                          <Maximize2 className="size-4" />
                                        </span>
                                      </div>
                                    </button>
                                  );
                                }
                                if (att.type === "audio") {
                                  return (
                                    <AudioPlayer
                                      key={i}
                                      url={att.url}
                                      duration={att.duration}
                                      isMe={isMe}
                                    />
                                  );
                                }
                                if (att.type === "contact" && att.contactData) {
                                  return (
                                    <ContactCard
                                      key={i}
                                      contactData={att.contactData}
                                      isMe={isMe}
                                    />
                                  );
                                }
                                if (att.type === "file") {
                                  return (
                                    <button
                                      type="button"
                                      key={i}
                                      onClick={() => safeDownloadAttachment(att.url, att.name || "document")}
                                      className={`flex items-center gap-2 p-2 rounded-lg text-xs font-semibold truncate cursor-pointer transition-all active:scale-[0.99] ${isMe
                                        ? "bg-white/80 text-purple-800 border border-purple-200 hover:bg-white"
                                        : "bg-white/80 text-indigo-700 border border-slate-300/80 hover:bg-white"
                                        }`}
                                      title="Click to download document"
                                    >
                                      <FileText className="size-3.5 shrink-0" />
                                      <span className="truncate">{att.name || "Attached Document"}</span>
                                      <Download className="size-3 shrink-0 ml-auto opacity-75" />
                                    </button>
                                  );
                                }
                                return null;
                              })}
                            </div>
                          )}

                          {/* WhatsApp Quoted Reply Box */}
                          {m.replyTo && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                scrollToMessage(m.replyTo?.messageId);
                              }}
                              className={`mb-2 rounded-xl border-l-4 px-2.5 py-1.5 text-xs cursor-pointer transition-all hover:opacity-95 select-none ${isMe
                                ? "border-purple-600 bg-white/70 text-slate-700"
                                : "border-indigo-600 bg-white/75 text-slate-700"
                                }`}
                              title="Click to jump to replied message"
                            >
                              <div
                                className={`font-bold text-[11px] truncate flex items-center gap-1 ${isMe ? "text-purple-700" : "text-indigo-600"
                                  }`}
                              >
                                <CornerUpLeft className="size-3 shrink-0" />
                                <span>{m.replyTo.senderName || "Replying to message"}</span>
                              </div>
                              <p
                                className={`text-[11px] truncate leading-tight mt-0.5 ${isMe ? "text-slate-600" : "text-slate-600"
                                  }`}
                              >
                                {m.replyTo.message ||
                                  (m.replyTo.hasAttachment
                                    ? `[${m.replyTo.attachmentType || "Attachment"}]`
                                    : "Message")}
                              </p>
                            </div>
                          )}

                          {/* Message Content with Clean Alignment & Timestamp */}
                          {(() => {
                            const isStructured = isStructuredMessageContent(m.message);
                            const receiptMeta = (
                              <>
                                {m.isPinned && (
                                  <span title="Pinned message">
                                    <Pin className="size-2.5 text-amber-600 rotate-45" />
                                  </span>
                                )}
                                {m.isEdited && (
                                  <span
                                    className={`italic text-[9px] ${isMe ? "text-purple-700/75" : "text-slate-500"}`}
                                  >
                                    (edited)
                                  </span>
                                )}
                                <span
                                  className={`font-mono text-[10px] ${isMe ? "text-purple-800/75" : "text-slate-500"}`}
                                >
                                  {formatMsgTime(m.createdAt)}
                                </span>
                                {isMe && renderReceipt(m)}
                              </>
                            );

                            if (isStructured) {
                              return (
                                <>
                                  {m.message && (
                                    <div className="text-[13px] sm:text-[13.5px] text-slate-900 min-w-0 text-left break-words [overflow-wrap:anywhere]">
                                      {renderMessageContent(m.message, m.mentions, isMe)}
                                    </div>
                                  )}
                                  <div className="mt-1 flex items-center justify-end gap-1 text-[10px] select-none leading-none">
                                    {receiptMeta}
                                  </div>
                                </>
                              );
                            }

                            return (
                              <div className="flow-root text-[13px] sm:text-[13.5px] leading-snug break-words [overflow-wrap:anywhere]">
                                {m.message && (
                                  <span className="text-slate-900">
                                    {renderMessageContent(m.message, m.mentions, isMe)}
                                  </span>
                                )}
                                <span className="inline-flex items-center gap-1 float-right pl-3 pt-1 text-[10px] select-none shrink-0 leading-none">
                                  {receiptMeta}
                                </span>
                              </div>
                            );
                          })()}

                          {/* WhatsApp-Style Message Options Menu */}
                          <div
                            data-message-menu
                            className={`absolute top-1.5 right-1.5 ${activeMenuMsgId === m._id ? "z-50" : "z-10"
                              }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuMsgId(activeMenuMsgId === m._id ? null : m._id);
                              }}
                              className={`p-0.5 rounded flex items-center justify-center transition-all cursor-pointer bg-transparent border-none opacity-75 hover:opacity-100 ${isMe
                                ? "text-purple-700/80 hover:text-purple-950"
                                : "text-slate-500 hover:text-slate-800"
                                }`}
                              title="Message Options"
                            >
                              <ChevronDown className="size-3.5" />
                            </button>

                            {activeMenuMsgId === m._id && (
                              <>
                                {/* Transparent Backdrop to close on click outside */}
                                <div
                                  className="fixed inset-0 z-40 bg-transparent cursor-default"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveMenuMsgId(null);
                                  }}
                                  onTouchStart={(e) => {
                                    e.stopPropagation();
                                    setActiveMenuMsgId(null);
                                  }}
                                />
                                <div
                                  data-message-menu
                                  onClick={(e) => e.stopPropagation()}
                                  style={{ backgroundColor: "#ffffff", opacity: 1 }}
                                  className={`absolute right-0 ${openUpwards ? "bottom-full mb-1.5" : "top-full mt-1.5"
                                    } bg-white opacity-100 rounded-2xl shadow-2xl border border-slate-200 py-1.5 z-50 w-44 text-xs text-slate-700 divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100`}
                                >
                                  {/* Reply: WhatsApp-Style instant reply */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleInitiateReply(m);
                                      setActiveMenuMsgId(null);
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-indigo-50 flex items-center gap-2 cursor-pointer text-slate-700 hover:text-indigo-700 font-semibold"
                                  >
                                    <CornerUpLeft className="size-3.5 text-indigo-600" />
                                    <span>Reply</span>
                                  </button>

                                  {/* Tag / Assign: Always available (before/after edit and after 30m) */}
                                  {!m.isOptimistic && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTaggingMessage(m);
                                        setActiveMenuMsgId(null);
                                      }}
                                      className="w-full px-3 py-2 text-left hover:bg-indigo-50 flex items-center gap-2 cursor-pointer text-indigo-700 font-semibold"
                                    >
                                      <UserCheck className="size-3.5 text-indigo-600" />
                                      <span>Tag / Assign Task</span>
                                    </button>
                                  )}

                                  {/* Quick React Option */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReactingMessageId(m._id);
                                      setActiveMenuMsgId(null);
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-700 font-semibold"
                                  >
                                    <Smile className="size-3.5 text-amber-500" />
                                    <span>React</span>
                                  </button>

                                  {/* Pin / Unpin Message */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleTogglePin(m);
                                      setActiveMenuMsgId(null);
                                    }}
                                    className="w-full px-3 py-2 text-left hover:bg-amber-50/80 flex items-center gap-2 cursor-pointer text-slate-700 hover:text-amber-700 font-semibold"
                                  >
                                    {m.isPinned ? (
                                      <>
                                        <PinOff className="size-3.5 text-amber-600" />
                                        <span>Unpin Message</span>
                                      </>
                                    ) : (
                                      <>
                                        <Pin className="size-3.5 text-amber-600" />
                                        <span>Pin Message</span>
                                      </>
                                    )}
                                  </button>

                                  {/* Copy full message text */}
                                  {m.message?.trim() && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const copied = await copyTextToClipboard(m.message);
                                        setActiveMenuMsgId(null);
                                        if (copied) {
                                          toast.success("Message copied");
                                        } else {
                                          toast.error("Unable to copy message");
                                        }
                                      }}
                                      className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-700 font-semibold"
                                    >
                                      <Copy className="size-3.5 text-slate-500" />
                                      <span>Copy Message</span>
                                    </button>
                                  )}

                                  {/* Edit: STRICT SENDER ONLY & 30-MINUTE WINDOW */}
                                  {isMe && !m.isOptimistic && (
                                    isWithinEditWindow(m.createdAt) ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingMessage(m);
                                          setActiveMenuMsgId(null);
                                        }}
                                        className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-800 font-semibold"
                                      >
                                        <Edit2 className="size-3.5 text-indigo-600" />
                                        <span>Edit Message</span>
                                      </button>
                                    ) : (
                                      <div
                                        className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-400 font-medium cursor-not-allowed select-none"
                                        title="Editing is only allowed within 30 minutes of sending"
                                      >
                                        <Edit2 className="size-3.5 text-slate-300" />
                                        <span>Edit (30m expired)</span>
                                      </div>
                                    )
                                  )}

                                  {/* Delete: Sender or Admin STRICTLY within 30-MINUTE WINDOW */}
                                  {(isMe || currentUserRole === "ADMIN") && !m.isOptimistic && (
                                    isWithinEditWindow(m.createdAt) ? (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteMessage(m)}
                                        className="w-full px-3 py-2 text-left hover:bg-rose-50 flex items-center gap-2 cursor-pointer text-rose-600 font-semibold"
                                      >
                                        <Trash2 className="size-3.5 text-rose-500" />
                                        <span>Delete</span>
                                      </button>
                                    ) : (
                                      <div
                                        className="w-full px-3 py-2 text-left flex items-center gap-2 text-slate-400 font-medium cursor-not-allowed select-none"
                                        title="Deleting is only allowed within 30 minutes of sending"
                                      >
                                        <Trash2 className="size-3.5 text-slate-300" />
                                        <span>Delete (30m expired)</span>
                                      </div>
                                    )
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          {/* WhatsApp Reaction Pill Badge at Bottom of Bubble */}
                          {m.reactions && m.reactions.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReactingMessageId(reactingMessageId === m._id ? null : m._id);
                              }}
                              className={`absolute -bottom-2.5 ${isMe ? "right-2" : "left-2"
                                } z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white border border-slate-200/90 shadow-2xs text-[11px] cursor-pointer hover:bg-slate-50 transition-all select-none`}
                              title={m.reactions.map((r) => `${r.userName || "User"}: ${r.emoji}`).join(", ")}
                            >
                              {Array.from(
                                m.reactions.reduce((acc, r) => {
                                  acc.set(r.emoji, (acc.get(r.emoji) || 0) + 1);
                                  return acc;
                                }, new Map<string, number>()).entries()
                              ).map(([emoji, count]) => (
                                <span key={emoji} className="flex items-center gap-0.5 leading-none">
                                  <span>{emoji}</span>
                                  {count > 1 && (
                                    <span className="text-[9.5px] font-bold text-slate-600">{count}</span>
                                  )}
                                </span>
                              ))}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Floating Scroll to Latest Button when scrolled up */}
      {showScrollDownBtn && (
        <button
          type="button"
          onClick={() => scrollToBottom("smooth")}
          title="Jump to latest messages"
          className="absolute right-4 sm:right-6 bottom-20 z-30 size-9 rounded-full bg-white/95 hover:bg-white text-slate-700 border border-slate-200 shadow-lg flex items-center justify-center cursor-pointer transition-all hover:scale-105 active:scale-95"
        >
          <ChevronDown className="size-4.5" />
        </button>
      )}

      {/* Live Audio Recorder Overlay */}
      {isRecordingAudio && (
        <div className="p-3.5 bg-white/90 backdrop-blur-xl border-t border-slate-200/60 shrink-0 shadow-2xs">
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

      {/* WhatsApp Replying Preview Banner */}
      {replyingTo && !isRecordingAudio && (
        <div className="px-3 sm:px-6 pt-2 pb-1 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-3 animate-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 border-l-4 border-indigo-600 pl-2.5 py-1 bg-white rounded-r-xl shadow-2xs border border-slate-200/60">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-600">
                <CornerUpLeft className="size-3.5 shrink-0" />
                <span className="truncate">Replying to {replyingTo.senderName || "Message"}</span>
              </div>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                {replyingTo.message || (replyingTo.hasAttachment ? `[${replyingTo.attachmentType || "Attachment"}]` : "Message")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReplyingTo(null)}
            className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0 transition-colors"
            title="Cancel reply (Esc)"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* 5. Apple Messages Frosted Dock */}
      {!isRecordingAudio && (
        <form
          onSubmit={handleSendMessage}
          className="px-2.5 sm:px-6 py-2 sm:py-3 bg-white/85 backdrop-blur-xl border-t border-slate-200/70 flex items-center gap-1.5 sm:gap-2.5 shrink-0 relative shadow-2xs"
        >
          {/* Floating WhatsApp-Style Text Format Pill on Selection or Toggle */}
          {formatSelection && (
            <TextFormatToolbar
              value={inputText}
              selection={formatSelection}
              allowEmptyCursor={isManualOpen}
              onApply={applyTextFormat}
              className="absolute bottom-full left-3 sm:left-6 mb-2"
            />
          )}
          {/* @ Mentions Dropdown */}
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

          {/* / Job Category Command Dropdown */}
          {jobCommandQuery !== null && (
            <JobCategoryDropdown
              query={jobCommandQuery}
              onSelect={handleSelectJobCategory}
              onClose={() => setJobCommandQuery(null)}
              selectedIndex={jobCommandSelectedIndex}
              setSelectedIndex={setJobCommandSelectedIndex}
            />
          )}

          {/* Attachment Menu Popup (Positioned on the right above Paperclip) */}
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
                className="absolute bottom-full right-4 mb-3 bg-white opacity-100 rounded-2xl shadow-xl border border-slate-200/80 p-2 z-50 flex flex-col gap-1 w-52 text-xs font-semibold text-slate-700 animate-in fade-in duration-150"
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

          {/* Job Assignee Dropdown */}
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
                className="absolute bottom-full right-4 mb-3 bg-white opacity-100 rounded-2xl shadow-xl border border-slate-200/80 p-3 z-50 w-72 text-xs space-y-2"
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
                        <span className={`size-2 rounded-full shrink-0 ${m.isOnline ? "bg-emerald-500 ring-1 ring-emerald-300" : "bg-slate-300"}`} />
                        <span className="truncate">{m.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] text-slate-400">
                          {m.role === "ADMIN" ? "Admin" : m.department || "Staff"}
                        </span>
                        {m.isOnline ? (
                          <span className="text-[9px] text-emerald-600 font-bold bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200">
                            Online
                          </span>
                        ) : (
                          <span className="text-[9px] text-slate-400 bg-slate-100 px-1 py-0.2 rounded">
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

          {/* 1. Main Text Box Capsule - Shifted to left (flex-1 min-w-0) */}
          <div
            className={`flex-1 min-w-0 bg-slate-100/80 hover:bg-slate-100 focus-within:bg-white border border-slate-200/80 focus-within:border-indigo-500 focus-within:ring-2 sm:focus-within:ring-4 focus-within:ring-indigo-500/10 transition-all flex flex-col justify-center px-3 sm:px-4 max-h-48 overflow-y-auto shadow-2xs ${pendingAttachments.length > 0 || inputText.includes("\n") || parseInt(textareaHeight, 10) > 26
              ? "py-1.5 min-h-[38px] sm:min-h-[42px] rounded-2xl"
              : "h-[38px] sm:h-[42px] rounded-full"
              }`}
          >
            {/* Inside Attachment Previews */}
            {pendingAttachments.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap px-0.5 pt-0.5 pb-1 border-b border-slate-200/60 mb-1">
                {pendingAttachments.map((att, i) => (
                  <div
                    key={i}
                    className="relative bg-white/95 rounded-full border border-slate-200 py-0.5 px-2 flex items-center gap-1.5 text-xs shadow-2xs shrink-0"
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
                className={`size-6 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${isManualOpen
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-slate-400 hover:text-indigo-600 hover:bg-slate-200/70"
                  }`}
              >
                <ListOrdered className="size-3.5 sm:size-4" />
              </button>
            </div>
          </div>

          {/* 2. Apple Circular Send Button - Shifted to left, directly after text box */}
          <button
            type="submit"
            disabled={(!inputText.trim() && pendingAttachments.length === 0) || sending}
            className={`size-9 sm:size-[42px] rounded-full font-bold text-xs flex items-center justify-center text-white transition-all shadow-md shrink-0 cursor-pointer ${(!inputText.trim() && pendingAttachments.length === 0) || sending
              ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
              : "bg-linear-to-tr from-indigo-600 via-indigo-600 to-blue-600 hover:scale-105 active:scale-95 shadow-indigo-600/30"
              }`}
            title="Send to Group"
          >
            {sending ? <Loader2 className="size-3.5 sm:size-4 animate-spin" /> : <Send className="size-3.5 sm:size-4 -ml-0.5" />}
          </button>

          {/* 3. Attach Button (Paperclip) - Shifted to right */}
          <button
            data-attach-btn
            type="button"
            onClick={() => setShowAttachMenu((prev) => !prev)}
            className={`size-9 sm:size-[42px] rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-2xs active:scale-95 ${showAttachMenu
              ? "bg-indigo-50 border-indigo-300 text-indigo-600 ring-2 ring-indigo-500/20"
              : "bg-slate-100/90 border-slate-200/80 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 hover:border-indigo-200"
              }`}
            title="Attach file, image, contact, or assign job"
          >
            <Paperclip className="size-4 sm:size-4.5" />
          </button>

          {/* 4. Mobile Camera Option - Shifted to right */}
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="sm:hidden size-9 rounded-full border border-slate-200/80 bg-slate-100/90 text-indigo-600 hover:bg-indigo-50 flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-2xs active:scale-95"
            title="Take photo with camera"
          >
            <Camera className="size-4" />
          </button>
        </form>
      )}

      {/* Contact Share Modal */}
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

      {/* Edit Message Modal (Strict Sender Only) */}
      {editingMessage && (
        <EditMessageModal
          message={editingMessage}
          members={members}
          currentUserId={String(currentUserId)}
          onSave={(updated) => {
            setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
            setEditingMessage(null);
            window.dispatchEvent(new CustomEvent("DOJO_TASKS_REFRESH"));
          }}
          onOpenTagAssign={(msg) => {
            setEditingMessage(null);
            setTaggingMessage(msg);
          }}
          onClose={() => setEditingMessage(null)}
        />
      )}

      {/* Quick Tag / Assign Forgotten Message Modal */}
      {taggingMessage && (
        <QuickAssignModal
          key={taggingMessage._id}
          isOpen={Boolean(taggingMessage)}
          onClose={() => setTaggingMessage(null)}
          message={taggingMessage}
          members={members}
          currentUserId={String(currentUserId)}
          currentUserName={user?.name || "Administrator"}
          currentUserRole={currentUserRole}
          onAssign={(updated) => {
            setMessages((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
            setTaggingMessage(null);
            window.dispatchEvent(new CustomEvent("DOJO_TASKS_REFRESH"));
          }}
        />
      )}
      {/* Full-Screen Image Lightbox Preview Modal */}
      {previewImage && (
        <ImagePreviewModal
          isOpen={Boolean(previewImage)}
          imageUrl={previewImage.url}
          imageName={previewImage.name}
          onClose={() => setPreviewImage(null)}
        />
      )}
    </div>
  );
};

export default Chat;