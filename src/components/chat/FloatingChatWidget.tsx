import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  MessageSquare,
  X,
  Maximize2,
  Send,
  Paperclip,
  Mic,
  Image as ImageIcon,
  FileText,
  UserPlus,
  Smile,
  Edit2,
  Trash2,
  Check,
  CheckCheck,
  Loader2,
  Briefcase,
  Camera,
  UserCheck,
  ChevronDown,
  CornerUpLeft,
  Download,
  Copy,
  Pin,
  PinOff,
  Upload,
  ListOrdered,
  Ban,
} from "lucide-react";
import api from "../../api/axios";
import { useAuth } from "../../../context/useAuth";
import { copyTextToClipboard } from "../../utils/clipboardUtils";
import type {
  ChatMessageItem,
  ChatMessageAttachment,
  ChatMessageMention,
  StakeholderMember,
  JobCategoryItem,
  ChatReplyTo,
} from "./types";
import {
  DISCUSSION_TAGS,
  JOB_CATEGORIES,
  isWithinEditWindow,
} from "./types";
import { AudioRecorder } from "./AudioRecorder";
import { AudioPlayer } from "./AudioPlayer";
import { ContactCard } from "./ContactCard";
import { ContactShareModal } from "./ContactShareModal";
import { MentionDropdown } from "./MentionDropdown";
import { EditMessageModal } from "./EditMessageModal";
import { JobCategoryDropdown } from "./JobCategoryDropdown";
import { QuickAssignModal } from "./QuickAssignModal";
import ImagePreviewModal from "./ImagePreviewModal";
import { TextFormatToolbar } from "./TextFormatToolbar";
import { useTextareaSelectionFormat } from "../../hooks/useTextareaSelectionFormat";
import { useDeletedMessageToast } from "../../hooks/useDeletedMessageToast";
import {
  buildDeletedTombstoneMessage,
  computeUpdatedReactions,
  formatChatTime,
  getDeletedNoticeLabel,
  getMessageReceiptStatus,
  isStructuredMessageContent,
  mergeChatMessages,
  renderFormattedChatText,
  resolveChatMessageTaskMeta,
} from "../../utils/chatFormatting";
import { safeDownloadAttachment, readChatFilesAsAttachments } from "../../utils/attachmentUtils";
import { getApiErrorMessage } from "../../utils/errorUtils";
import toast from "react-hot-toast";

export const FloatingChatWidget: React.FC = () => {
  const { user } = useAuth();
  const currentUserId = user?.userId || user?._id || user?.id;
  const currentUserRole = user?.role || "EMPLOYEE";
  const navigate = useNavigate();

  // Floating Position & Dragging State
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    // Default to bottom-right corner (clearing mobile bottom tab bar below 768px)
    const isMobileViewport = typeof window !== "undefined" && window.innerWidth < 768;
    const initX = typeof window !== "undefined" ? window.innerWidth - (isMobileViewport ? 72 : 84) : 300;
    const initY = typeof window !== "undefined" ? window.innerHeight - (isMobileViewport ? 148 : 84) : 500;
    return { x: Math.max(16, initX), y: Math.max(16, initY) };
  });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{ pointerX: number; pointerY: number; posX: number; posY: number }>({
    pointerX: 0,
    pointerY: 0,
    posX: 0,
    posY: 0,
  });
  const hasDraggedRef = useRef(false);

  // Widget Open/Collapse State
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  // Chat Data State
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [members, setMembers] = useState<StakeholderMember[]>([]);
  const [inputText, setInputText] = useState("");
  const [selectedTag, setSelectedTag] = useState<string>("general");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);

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

  // Image Preview Lightbox State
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
  const initialOpenedScrollRef = useRef(false);
  const dragDepthRef = useRef(0);
  const [showScrollDownBtn, setShowScrollDownBtn] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [textareaHeight, setTextareaHeight] = useState("24px");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const lastServerTimeRef = useRef<string | null>(null);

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
    onAfterFormat: () => {
      window.requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.style.height = "24px";
        const calculatedH =
          el.value.includes("\n") || el.scrollHeight > 26
            ? `${Math.min(el.scrollHeight, 96)}px`
            : "24px";
        setTextareaHeight(calculatedH);
        el.style.height = calculatedH;
      });
    },
  });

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
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  // WhatsApp-Style Scroll & Highlight Original Message
  const scrollToMessage = (msgId?: string | null) => {
    if (!msgId) return;
    const el = document.getElementById(`floating-msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-indigo-500", "ring-offset-2", "transition-all", "duration-500");
      setTimeout(() => {
        el.classList.remove("ring-2", "ring-indigo-500", "ring-offset-2");
      }, 1500);
    }
  };

  // Ensure widget stays on screen on window resize
  useEffect(() => {
    const handleResize = () => {
      setPosition((prev) => ({
        x: Math.min(prev.x, window.innerWidth - 80),
        y: Math.min(prev.y, window.innerHeight - 80),
      }));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Sync unread count from shared Layout notification poller instead of running a duplicate timer
  useEffect(() => {
    if (isOpen) return;
    const handleUnreadSync = (event: Event) => {
      const nextCount = Number((event as CustomEvent<number>).detail ?? 0);
      setUnreadCount(nextCount);
    };
    window.addEventListener("DS_CHAT_UNREAD_SYNC", handleUnreadSync);
    return () => {
      window.removeEventListener("DS_CHAT_UNREAD_SYNC", handleUnreadSync);
    };
  }, [isOpen]);

  // Notify live inside widget when another stakeholder deletes a message
  useDeletedMessageToast({ messages, currentUserId, loading, enabled: isOpen });

  // Fetch group messages when open (uses incremental ?since= delta sync on silent polls)
  const fetchMessages = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const since = silent ? lastServerTimeRef.current : null;
      const params: Record<string, string | number> = since ? { since } : { limit: 60 };
      const res = await api.get("/chat/group", { params });
      if (res.data?.success) {
        const incoming: ChatMessageItem[] = res.data.messages || [];
        if (since && res.data.incremental) {
          if (incoming.length > 0) {
            setMessages((prev) => mergeChatMessages(prev, incoming));
          }
        } else {
          setMessages((prev) => mergeChatMessages(prev, incoming, { replace: true }));
        }
        if (Array.isArray(res.data.members)) {
          setMembers(res.data.members);
        }
        if (res.data.serverTime) {
          lastServerTimeRef.current = res.data.serverTime;
        }
        setUnreadCount(0);
      }
    } catch (err) {
      console.error("Failed to load chat in floating widget:", err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      lastServerTimeRef.current = null;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/chat/group", { params: { limit: 60 } });
        if (!cancelled && res.data?.success) {
          setMessages(res.data.messages || []);
          setMembers(res.data.members || []);
          if (res.data.serverTime) {
            lastServerTimeRef.current = res.data.serverTime;
          }
          setUnreadCount(0);
          window.dispatchEvent(new CustomEvent("DS_CHAT_UNREAD_SYNC", { detail: 0 }));
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to load chat in floating widget:", err);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    const interval = setInterval(() => {
      if (!document.hidden) {
        void fetchMessages(true);
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isOpen, fetchMessages]);

  const scrollToLatest = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = messagesContainerRef.current;
    if (el && behavior === "auto") {
      el.scrollTop = el.scrollHeight;
      isNearBottomRef.current = true;
      setShowScrollDownBtn(false);
      return;
    }
    messagesEndRef.current?.scrollIntoView({ behavior, block: "end" });
  }, []);

  const handleWidgetScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distFromBottom < 100;
    setShowScrollDownBtn(distFromBottom > 150);
  };

  useEffect(() => {
    if (!isOpen) {
      initialOpenedScrollRef.current = false;
      return;
    }
    if (messages.length === 0) return;
    if (!initialOpenedScrollRef.current) {
      initialOpenedScrollRef.current = true;
      const raf = window.requestAnimationFrame(() => scrollToLatest("auto"));
      return () => window.cancelAnimationFrame(raf);
    }
    if (isNearBottomRef.current) {
      scrollToLatest("smooth");
    }
  }, [messages.length, isOpen, scrollToLatest]);

  // Pointer Dragging Handlers
  const handlePointerDown = (e: React.PointerEvent) => {
    // Only drag with left mouse button or touch
    if (e.button !== 0) return;
    setIsDragging(true);
    hasDraggedRef.current = false;
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      posX: position.x,
      posY: position.y,
    };

    const handlePointerMove = (moveEvt: PointerEvent) => {
      const dx = moveEvt.clientX - dragStartRef.current.pointerX;
      const dy = moveEvt.clientY - dragStartRef.current.pointerY;

      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        hasDraggedRef.current = true;
      }

      const newX = Math.max(16, Math.min(window.innerWidth - 76, dragStartRef.current.posX + dx));
      const newY = Math.max(16, Math.min(window.innerHeight - 76, dragStartRef.current.posY + dy));
      setPosition({ x: newX, y: newY });
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
  };

  const handleIconClick = () => {
    if (hasDraggedRef.current) return;
    setIsOpen((prev) => !prev);
  };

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

  const handleFileDragEnter = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleFileDragOver = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
  };

  const handleFileDragLeave = (e: React.DragEvent) => {
    if (!Array.from(e.dataTransfer?.types || []).includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleFileDrop = (e: React.DragEvent) => {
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
          textareaRef.current.value.includes("\n") || textareaRef.current.scrollHeight > 26
            ? `${Math.min(textareaRef.current.scrollHeight, 96)}px`
            : "24px";
        setTextareaHeight(calculatedH);
        textareaRef.current.style.height = calculatedH;
      }
    }, 0);
  };

  // Input typing and @ mentions & / job command detection
  const handleTextInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart;
    setInputText(val);

    e.target.style.height = "24px";
    const calculatedH =
      val.includes("\n") || e.target.scrollHeight > 26
        ? `${Math.min(e.target.scrollHeight, 96)}px`
        : "24px";
    setTextareaHeight(calculatedH);
    e.target.style.height = calculatedH;

    const textBeforeCursor = val.slice(0, cursorPos);

    // 1. Check for '@' symbol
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

    // 2. Check for '/' job command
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

    // Self assignment for @me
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
          textareaRef.current.value.includes("\n") || textareaRef.current.scrollHeight > 26
            ? `${Math.min(textareaRef.current.scrollHeight, 96)}px`
            : "24px";
        setTextareaHeight(calculatedH);
        textareaRef.current.style.height = calculatedH;
      }
    }, 0);
  };

  // Key navigation for @ mention dropdown & Enter to send
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // 1. Job Command dropdown navigation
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

    // 2. Mention dropdown navigation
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

  // Send Message
  const handleSendMessage = async () => {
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

    setMessages((prev) => [...prev, optimisticMsg]);
    setInputText("");
    setTextareaHeight("24px");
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
    setTextareaHeight("24px");
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);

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
        setMessages((prev) => prev.map((m) => (m._id === tempId ? res.data.message : m)));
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

  // Long-press detection on touch devices for WhatsApp quick reactions
  const handleTouchStart = (msg: ChatMessageItem) => {
    longPressTimerRef.current = setTimeout(() => {
      setReactingMessageId(msg._id);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(35);
      }
    }, 400);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTouchCancel = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // WhatsApp Quick Reactions Handler
  const handleReact = async (messageId: string, emoji: string) => {
    try {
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
      fetchMessages(true);
    }
  };

  // Pin / Unpin a message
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
      fetchMessages(true);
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

  const handleAssignSaved = (updatedMsg: ChatMessageItem) => {
    setMessages((prev) => prev.map((m) => (m._id === updatedMsg._id ? updatedMsg : m)));
    setTaggingMessage(null);
    window.dispatchEvent(new CustomEvent("DOJO_TASKS_REFRESH"));
  };

  // Delete message (sender or admin within 30 minutes)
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

  const formatTime = formatChatTime;

  // WhatsApp-style Delivery & Read Receipts
  const renderReceipt = (m: ChatMessageItem) => {
    const status = getMessageReceiptStatus(m, members, currentUserId);
    if (status === "optimistic") {
      return (
        <span title="Sending...">
          <Check className="size-2.5 text-indigo-200/70" />
        </span>
      );
    }
    if (status === "read") {
      return (
        <span title="Read by all participants">
          <CheckCheck className="size-3 text-[#38bdf8]" />
        </span>
      );
    }
    if (status === "delivered") {
      return (
        <span title="Delivered (all members online)">
          <CheckCheck className="size-3 text-indigo-200" />
        </span>
      );
    }
    return (
      <span title="Sent (some members offline)">
        <Check className="size-2.5 text-indigo-200" />
      </span>
    );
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
      variant: "widget",
    });

  return (
    <>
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
      {/* Mobile Camera Native Capture Input */}
      <input
        type="file"
        ref={cameraInputRef}
        onChange={handleCameraCapture}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* Floating Chat Container */}
      <div
        ref={widgetRef}
        className="fixed z-40 select-none"
        style={{ left: `${position.x}px`, top: `${position.y}px` }}
      >
        {/* Floating Trigger Icon */}
        <div className="relative">
          <button
            type="button"
            onPointerDown={handlePointerDown}
            onClick={handleIconClick}
            className={`size-12 md:size-14 rounded-full shadow-lg flex items-center justify-center transition-[background-color,transform] duration-150 ${isDragging ? "cursor-grabbing ring-4 ring-blue-400/40 scale-105" : "cursor-grab"
              } ${isOpen
                ? "bg-slate-900 text-white rotate-90"
                : "max-md:bg-[#007aff] bg-blue-600 hover:bg-blue-700 text-white active:scale-[0.97]"
              }`}
            title="DS Nexus Team Chat (Drag to reposition, click to open)"
          >
            {isOpen ? <X className="size-6" /> : <MessageSquare className="size-6" />}
          </button>

          {/* Unread Alert Badge */}
          {!isOpen && unreadCount > 0 && (
            <span
              className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1 rounded-full bg-rose-600 text-white text-[11px] font-semibold font-mono flex items-center justify-center border-2 border-white shadow-sm"
              title={`${unreadCount} unread message${unreadCount > 1 ? "s" : ""}`}
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </div>

        {/* Small Floating Window */}
        {isOpen && (
          <div
            onDragEnter={handleFileDragEnter}
            onDragOver={handleFileDragOver}
            onDragLeave={handleFileDragLeave}
            onDrop={handleFileDrop}
            className="fixed bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 z-50"
            style={{
              width: "min(400px, calc(100vw - 32px))",
              height: "min(560px, calc(100vh - 120px))",
              bottom: window.innerHeight - position.y > 580 ? "auto" : "80px",
              top: window.innerHeight - position.y > 580 ? `${position.y + 70}px` : "auto",
              right: window.innerWidth - position.x > 420 ? "auto" : "16px",
              left: window.innerWidth - position.x > 420 ? `${position.x}px` : "auto",
            }}
          >
            {isDraggingFile && (
              <div className="absolute inset-0 z-50 bg-indigo-600/15 backdrop-blur-xs border-2 border-dashed border-indigo-500 rounded-2xl flex flex-col items-center justify-center gap-2 pointer-events-none">
                <div className="w-11 h-11 rounded-xl bg-white shadow-md flex items-center justify-center text-indigo-600">
                  <Upload className="size-5" />
                </div>
                <p className="text-xs font-bold text-indigo-950 bg-white/90 px-3 py-1 rounded-full shadow-xs">
                  Drop any file to attach
                </p>
              </div>
            )}
            {/* Header */}
            <div className="px-4 py-3 bg-[#0f172a] text-white flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
                  <MessageSquare className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs font-semibold text-white truncate">Team Discussion</h3>
                    <span className="size-2 rounded-full bg-emerald-400 shrink-0"></span>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate">
                    {members.filter((m) => m.isOnline).length} Online • {members.length} Members
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 text-slate-300">
                {/* Maximize to full Chat page */}
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    navigate("/chat");
                  }}
                  className="p-1.5 rounded-lg hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Maximize to full Team Chat page"
                >
                  <Maximize2 className="size-3.5" />
                </button>
                {/* Minimize / Close */}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Close chat window"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Active Topic Tag / Job Assignment Notice */}
            {(selectedTag !== "general" || assignedJobMember) && (
              <div className="px-3 py-1.5 bg-indigo-50 border-b border-indigo-100 flex items-center justify-between text-[11px] text-indigo-900 shrink-0">
                <div className="flex items-center gap-1.5 truncate">
                  {selectedTag !== "general" && (
                    <span className="font-bold">
                      Tag: {DISCUSSION_TAGS.find((t) => t.id === selectedTag)?.label}
                    </span>
                  )}
                  {assignedJobMember && (
                    <span className="inline-flex items-center gap-1 font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.2 rounded">
                      <Briefcase className="size-2.5" />
                      <span>Job: {assignedJobMember.name}</span>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTag("general");
                    setAssignedJobMember(null);
                  }}
                  className="text-indigo-400 hover:text-indigo-700 cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              </div>
            )}

            {/* Pinned Message Banner (WhatsApp Style) */}
            {(() => {
              const pinnedMsgs = messages
                .filter((m) => m.isPinned && !m.isDeleted)
                .sort(
                  (a, b) =>
                    new Date(b.pinnedAt || b.createdAt).getTime() -
                    new Date(a.pinnedAt || a.createdAt).getTime()
                );
              if (pinnedMsgs.length === 0) return null;
              const safeIdx = Math.min(pinnedIndex, pinnedMsgs.length - 1);
              const activePin = pinnedMsgs[safeIdx];
              return (
                <div
                  onClick={() => scrollToMessage(activePin._id)}
                  className="px-3 py-1.5 bg-white/95 border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0 cursor-pointer hover:bg-amber-50/40 transition-colors"
                  title="Click to jump to pinned message"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1 border-l-2 border-amber-500 pl-2">
                    <Pin className="size-3 text-amber-600 rotate-45 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-[10px] font-bold text-amber-700 leading-tight">
                        <span>Pinned</span>
                        {pinnedMsgs.length > 1 && (
                          <span className="font-mono text-amber-600">
                            ({safeIdx + 1}/{pinnedMsgs.length})
                          </span>
                        )}
                        <span className="text-slate-400 font-medium truncate">
                          • {activePin.senderName}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 truncate leading-tight">
                        {activePin.message || `[${activePin.attachments?.[0]?.type || "Attachment"}]`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    {pinnedMsgs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPinnedIndex((p) => (p + 1) % pinnedMsgs.length)}
                        className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        Next
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTogglePin(activePin)}
                      className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Unpin message"
                    >
                      <PinOff className="size-3" />
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Message Thread Body */}
            <div
              ref={messagesContainerRef}
              onScroll={handleWidgetScroll}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3 whatsapp-light-canvas text-xs relative"
            >
              {loading && messages.length === 0 ? (
                <div className="py-20 text-center text-slate-400 flex flex-col items-center gap-2">
                  <Loader2 className="size-6 animate-spin text-indigo-600" />
                  <span className="text-[11px]">Loading discussions...</span>
                </div>
              ) : messages.length === 0 ? (
                <div className="py-20 text-center text-slate-400 text-xs">
                  No messages yet. Send a message to start collaboration!
                </div>
              ) : (
                messages.map((m) => {
                  const isMe = String(m.senderId) === String(currentUserId);
                  const tagConfig = DISCUSSION_TAGS.find((t) => t.id === m.tag);
                  const msgIndex = messages.findIndex((item) => item._id === m._id);
                  const isLastFew = messages.length > 2 && messages.slice(-3).some((lastMsg) => lastMsg._id === m._id);
                  const isLast = messages[messages.length - 1]?._id === m._id;
                  const openUpwards = msgIndex >= 2 && (isLastFew || isLast);

                  return (
                    <div
                      key={m._id}
                      className={`flex flex-col ${isMe ? "items-end" : "items-start"} group relative`}
                    >
                      <div
                        id={`floating-msg-${m._id}`}
                        onDoubleClick={m.isDeleted ? undefined : () => handleInitiateReply(m)}
                        onTouchStart={m.isDeleted ? undefined : () => handleTouchStart(m)}
                        onTouchEnd={m.isDeleted ? undefined : handleTouchEnd}
                        onTouchMove={m.isDeleted ? undefined : handleTouchCancel}
                        onContextMenu={
                          m.isDeleted
                            ? undefined
                            : (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setReactingMessageId(m._id);
                            }
                        }
                        className={`relative min-w-0 ${m.isDeleted ? "pl-2.5 pr-2.5 py-1.5" : "pl-2.5 pr-8 pt-1.5"
                          } min-w-[88px] ${!m.isDeleted && m.reactions && m.reactions.length > 0 ? "pb-2.5" : "pb-1"
                          } rounded-xl max-w-[85%] shadow-xs transition-all select-none ${m.isDeleted ? "cursor-default" : "cursor-pointer"
                          } ${isMe
                            ? "bg-linear-to-br from-indigo-600 via-indigo-600 to-blue-600 text-white rounded-tr-xs shadow-indigo-600/15"
                            : "bg-white text-slate-900 border border-slate-200/80 rounded-tl-xs shadow-slate-900/5"
                          }`}
                        title={m.isDeleted ? undefined : "Long-press to react, or click arrow for options"}
                      >
                        {m.isDeleted ? (
                          <div className="flex items-center justify-between gap-2.5 py-0.5 select-none">
                            <div
                              className={`flex items-center gap-1.5 text-[11px] italic ${isMe ? "text-indigo-100/90" : "text-slate-500"
                                }`}
                            >
                              <Ban
                                className={`size-3 shrink-0 ${isMe ? "text-indigo-200/80" : "text-slate-400"
                                  }`}
                              />
                              <span>{getDeletedNoticeLabel(m, currentUserId)}</span>
                            </div>
                            <span
                              className={`font-mono text-[9px] shrink-0 ${isMe ? "text-indigo-100/80" : "text-slate-400"
                                }`}
                            >
                              {formatTime(m.createdAt)}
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
                                  className={`absolute -top-10.5 ${isMe ? "right-1" : "left-1"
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
                                        className={`text-base p-0.5 hover:scale-130 active:scale-95 transition-transform cursor-pointer rounded-full ${hasReacted ? "bg-indigo-100 ring-1 ring-indigo-400" : "hover:bg-slate-100"
                                          }`}
                                      >
                                        {emoji}
                                      </button>
                                    );
                                  })}
                                </div>
                              </>
                            )}
                            {/* Header: Incoming Sender Name & Role only */}
                            {!isMe && (
                              <div className="flex items-center gap-1 mb-0.5 text-[11px] leading-tight flex-wrap">
                                <span className="font-bold truncate text-indigo-700">
                                  {m.senderName}
                                </span>
                                {m.senderRole === "ADMIN" ? (
                                  <span className="text-[9.5px] font-medium text-indigo-600/80">
                                    • Admin
                                  </span>
                                ) : (
                                  m.senderDepartment && (
                                    <span className="text-[9.5px] text-slate-400">
                                      • {m.senderDepartment}
                                    </span>
                                  )
                                )}

                                {m.tag && m.tag !== "general" && tagConfig && (
                                  <span className="text-[9.5px] font-semibold text-slate-600 inline-flex items-center gap-0.5">
                                    <span>{tagConfig.icon}</span>
                                    <span>{tagConfig.label}</span>
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Outgoing Topic Tag if present */}
                            {isMe && m.tag && m.tag !== "general" && tagConfig && (
                              <div className="mb-0.5 flex items-center gap-1 text-[9.5px] font-semibold text-indigo-100">
                                <span>{tagConfig.icon}</span>
                                <span>{tagConfig.label}</span>
                              </div>
                            )}

                            {/* Job Category label only if not already inline in message text */}
                            {m.jobCategory &&
                              !(m.message || "").toLowerCase().includes(`/${m.jobCategory.toLowerCase()}`) && (
                                <div className="mb-0.5 flex items-center">
                                  <span
                                    className={`text-[10px] font-mono font-bold ${isMe ? "text-cyan-200" : "text-sky-700"
                                      }`}
                                  >
                                    /{m.jobCategory}
                                  </span>
                                </div>
                              )}

                            {/* Job Assignment Pill */}
                            {m.assignedTo && m.assignedTo.name && (
                              <div
                                className={`mb-1 p-1 rounded-md text-[9.5px] flex items-center justify-between gap-1.5 font-semibold ${isMe ? "bg-white/20 text-white" : "bg-amber-50 text-amber-900 border border-amber-200"
                                  }`}
                              >
                                <span className="flex items-center gap-1 min-w-0 truncate">
                                  <Briefcase className="size-2.5 shrink-0 text-amber-500" />
                                  <span className="truncate">Assigned: {m.assignedTo.name}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setIsOpen(false);
                                    navigate("/tasks");
                                  }}
                                  className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${isMe
                                    ? "bg-white/25 hover:bg-white/35 text-white"
                                    : "bg-white hover:bg-indigo-50 text-indigo-700 border border-amber-200"
                                    }`}
                                  title="View on Dojo"
                                >
                                  Dojo ↗
                                </button>
                              </div>
                            )}

                            {/* Attachments */}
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
                                          loading="lazy"
                                          decoding="async"
                                          className="max-h-48 w-auto object-cover rounded-lg group-hover:brightness-95 transition-[filter]"
                                        />
                                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition-colors pointer-events-none opacity-0 group-hover:opacity-100">
                                          <span className="p-1 rounded-full bg-slate-900/80 text-white shadow-lg backdrop-blur-xs">
                                            <Maximize2 className="size-3.5" />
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
                                        className={`flex items-center gap-2 p-1.5 rounded-lg text-xs font-semibold truncate cursor-pointer transition-all active:scale-[0.99] ${isMe
                                          ? "bg-white/15 text-white border border-white/20 hover:bg-white/25"
                                          : "bg-slate-100 text-indigo-700 border border-slate-200 hover:bg-slate-200/70"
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
                                className={`mb-1.5 rounded-lg border-l-[3.5px] px-2 py-1 text-xs cursor-pointer transition-all hover:opacity-95 select-none ${isMe
                                  ? "border-white/90 bg-black/20 text-white/90"
                                  : "border-indigo-600 bg-indigo-50/80 text-slate-700"
                                  }`}
                                title="Click to jump to replied message"
                              >
                                <div
                                  className={`font-bold text-[10px] truncate flex items-center gap-1 ${isMe ? "text-indigo-200" : "text-indigo-600"
                                    }`}
                                >
                                  <CornerUpLeft className="size-2.5 shrink-0" />
                                  <span>{m.replyTo.senderName || "Replying to message"}</span>
                                </div>
                                <p
                                  className={`text-[10px] truncate leading-tight mt-0.5 ${isMe ? "text-white/80" : "text-slate-600"
                                    }`}
                                >
                                  {m.replyTo.message ||
                                    (m.replyTo.hasAttachment
                                      ? `[${m.replyTo.attachmentType || "Attachment"}]`
                                      : "Message")}
                                </p>
                              </div>
                            )}

                            {/* Message Text with Clean Alignment & Timestamp */}
                            {(() => {
                              const isStructured = isStructuredMessageContent(m.message);
                              const receiptMeta = (
                                <>
                                  {m.isPinned && (
                                    <span title="Pinned message">
                                      <Pin className="size-2.5 text-amber-400 rotate-45" />
                                    </span>
                                  )}
                                  {m.isEdited && <span className="italic opacity-70">(edited)</span>}
                                  <span className={`font-mono ${isMe ? "text-indigo-100/90" : "text-slate-400"}`}>
                                    {formatTime(m.createdAt)}
                                  </span>
                                  {isMe && renderReceipt(m)}
                                </>
                              );

                              if (isStructured) {
                                return (
                                  <>
                                    {m.message && (
                                      <div
                                        className={`text-xs min-w-0 text-left break-words [overflow-wrap:anywhere] ${isMe ? "text-white" : "text-slate-900"
                                          }`}
                                      >
                                        {renderMessageContent(m.message, m.mentions, isMe)}
                                      </div>
                                    )}
                                    <div className="mt-1 flex items-center justify-end gap-1 text-[9px] select-none leading-none">
                                      {receiptMeta}
                                    </div>
                                  </>
                                );
                              }

                              return (
                                <div className="flow-root text-xs leading-snug break-words [overflow-wrap:anywhere]">
                                  {m.message && (
                                    <span className={isMe ? "text-white" : "text-slate-900"}>
                                      {renderMessageContent(m.message, m.mentions, isMe)}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-1 float-right pl-2.5 pt-0.5 text-[9px] select-none shrink-0 leading-none">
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
                                  ? "text-white/90 hover:text-white"
                                  : "text-slate-500 hover:text-slate-800"
                                  }`}
                                title="Message Options"
                              >
                                <ChevronDown className="size-3" />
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
                                    className={`absolute right-0 ${openUpwards ? "bottom-full mb-1.5" : "top-full mt-1.5"
                                      } bg-white opacity-100 rounded-xl shadow-2xl border border-slate-200 py-1 z-50 w-40 text-xs text-slate-700 divide-y divide-slate-100 animate-in fade-in zoom-in-95 duration-100`}
                                  >
                                    {/* Reply: WhatsApp-Style instant reply */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleInitiateReply(m);
                                        setActiveMenuMsgId(null);
                                      }}
                                      className="w-full px-3 py-1.5 text-left hover:bg-indigo-50 flex items-center gap-2 cursor-pointer text-slate-700 hover:text-indigo-700 font-semibold"
                                    >
                                      <CornerUpLeft className="size-3 text-indigo-600" />
                                      <span>Reply</span>
                                    </button>

                                    {/* Tag / Assign Task: Always available (before/after edit and after 30m) */}
                                    {!m.isOptimistic && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTaggingMessage(m);
                                          setActiveMenuMsgId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-left hover:bg-indigo-50 flex items-center gap-2 cursor-pointer text-indigo-700 font-semibold"
                                      >
                                        <UserCheck className="size-3 text-indigo-600" />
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
                                      className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-700 font-semibold"
                                    >
                                      <Smile className="size-3 text-amber-500" />
                                      <span>React</span>
                                    </button>

                                    {/* Pin / Unpin Message */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        handleTogglePin(m);
                                        setActiveMenuMsgId(null);
                                      }}
                                      className="w-full px-3 py-1.5 text-left hover:bg-amber-50/80 flex items-center gap-2 cursor-pointer text-slate-700 hover:text-amber-700 font-semibold"
                                    >
                                      {m.isPinned ? (
                                        <>
                                          <PinOff className="size-3 text-amber-600" />
                                          <span>Unpin</span>
                                        </>
                                      ) : (
                                        <>
                                          <Pin className="size-3 text-amber-600" />
                                          <span>Pin</span>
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
                                        className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-700 font-semibold"
                                      >
                                        <Copy className="size-3 text-slate-500" />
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
                                          className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer text-slate-800 font-semibold"
                                        >
                                          <Edit2 className="size-3 text-indigo-600" />
                                          <span>Edit Message</span>
                                        </button>
                                      ) : (
                                        <div
                                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-400 font-medium cursor-not-allowed select-none"
                                          title="Editing is only allowed within 30 minutes of sending"
                                        >
                                          <Edit2 className="size-3 text-slate-300" />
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
                                          className="w-full px-3 py-1.5 text-left hover:bg-rose-50 flex items-center gap-2 cursor-pointer text-rose-600 font-semibold"
                                        >
                                          <Trash2 className="size-3 text-rose-500" />
                                          <span>Delete</span>
                                        </button>
                                      ) : (
                                        <div
                                          className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-slate-400 font-medium cursor-not-allowed select-none"
                                          title="Deleting is only allowed within 30 minutes of sending"
                                        >
                                          <Trash2 className="size-3 text-slate-300" />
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
                                className={`absolute -bottom-2 ${isMe ? "right-2" : "left-2"
                                  } z-20 inline-flex items-center gap-0.5 px-1 py-0.2 rounded-full bg-white border border-slate-200/90 shadow-2xs text-[10px] cursor-pointer hover:bg-slate-50 transition-all select-none`}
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
                                      <span className="text-[9px] font-bold text-slate-600">{count}</span>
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
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {showScrollDownBtn && (
              <button
                type="button"
                onClick={() => scrollToLatest("smooth")}
                title="Scroll to latest"
                className="absolute right-3 bottom-16 z-30 size-8 rounded-full bg-white text-slate-700 border border-slate-200 shadow-md flex items-center justify-center cursor-pointer hover:bg-slate-50"
              >
                <ChevronDown className="size-4" />
              </button>
            )}

            {/* Live Audio Recorder Overlay */}
            {isRecordingAudio && (
              <div className="p-3 bg-white border-t border-slate-200 shrink-0">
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
              <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 animate-in slide-in-from-bottom-2 duration-150">
                <div className="flex items-center gap-2 min-w-0 flex-1 border-l-4 border-indigo-600 pl-2 py-0.5 bg-white rounded-r-lg shadow-2xs border border-slate-200/60">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 text-[11px] font-bold text-indigo-600">
                      <CornerUpLeft className="size-3 shrink-0" />
                      <span className="truncate">Replying to {replyingTo.senderName || "Message"}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">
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
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            {/* Input Bar */}
            {!isRecordingAudio && (
              <div className="p-3 bg-white border-t border-slate-200 relative shrink-0">
                {/* Floating WhatsApp-Style Text Format Pill on Selection or Toggle */}
                {formatSelection && (
                  <TextFormatToolbar
                    value={inputText}
                    selection={formatSelection}
                    allowEmptyCursor={isManualOpen}
                    onApply={applyTextFormat}
                    className="absolute bottom-full left-3 mb-2"
                  />
                )}
                {/* @ Mentions Autocomplete Dropdown */}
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

                {/* Attachment Menu Popup */}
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
                      className="absolute bottom-full right-3 mb-2 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 flex flex-col gap-1 w-44 text-xs font-semibold text-slate-700 animate-in fade-in duration-150"
                    >
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                      >
                        <ImageIcon className="size-4 text-emerald-600" />
                        <span>Upload Image</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                      >
                        <FileText className="size-4 text-blue-600" />
                        <span>Upload File / Doc</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowContactModal(true);
                          setShowAttachMenu(false);
                        }}
                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                      >
                        <UserPlus className="size-4 text-indigo-600" />
                        <span>Share Contact</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAssignDropdown((prev) => !prev);
                          setShowAttachMenu(false);
                        }}
                        className="flex items-center gap-2 p-2 rounded-xl hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                      >
                        <Briefcase className="size-4 text-amber-600" />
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
                      className="absolute bottom-full right-3 mb-2 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50 w-64 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>Assign this Job to:</span>
                        <button
                          type="button"
                          onClick={() => setShowAssignDropdown(false)}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-1">
                        {members.map((m) => (
                          <button
                            key={m.userId}
                            type="button"
                            onClick={() => {
                              setAssignedJobMember({ userId: m.userId, name: m.name, role: m.role });
                              setShowAssignDropdown(false);
                              toast.success(`Job will be assigned to ${m.name}`);
                            }}
                            className="w-full text-left p-1.5 rounded-lg hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-semibold truncate cursor-pointer flex items-center justify-between"
                          >
                            <div className="flex items-center gap-1.5 truncate mr-1">
                              <span className={`size-1.5 rounded-full shrink-0 ${m.isOnline ? "bg-emerald-500" : "bg-slate-300"}`} />
                              <span className="truncate">{m.name}</span>
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {m.isOnline ? (
                                <span className="text-emerald-600 font-bold">Online</span>
                              ) : (
                                <span>Offline</span>
                              )}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div className="flex items-center gap-1.5">
                  {/* 1. Main Text Box Capsule - Shifted to left (flex-1 min-w-0) */}
                  <div
                    className={`flex-1 min-w-0 bg-slate-100/80 hover:bg-slate-100 focus-within:bg-white border border-slate-200/80 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/10 transition-all px-3 flex flex-col justify-center max-h-48 overflow-y-auto shadow-2xs ${pendingAttachments.length > 0 || inputText.includes("\n") || parseInt(textareaHeight, 10) > 25
                      ? "py-1.5 min-h-[36px] rounded-xl"
                      : "h-[36px] rounded-full"
                      }`}
                  >
                    {/* Inside-Box Pending Attachments Preview Chips */}
                    {pendingAttachments.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap px-0.5 pt-0.5 pb-1 border-b border-slate-200/70 mb-1 max-h-24 overflow-y-auto">
                        {pendingAttachments.map((att, i) => (
                          <div
                            key={i}
                            className="relative bg-white rounded-full border border-slate-200/90 pl-1.5 pr-2 py-0.5 flex items-center gap-1 text-[11px] shrink-0 shadow-2xs group"
                          >
                            {att.type === "image" && (
                              <img src={att.url} alt="preview" className="size-4.5 rounded-full object-cover" />
                            )}
                            {att.type === "audio" && <Mic className="size-3 text-rose-600" />}
                            {att.type === "contact" && <UserPlus className="size-3 text-indigo-600" />}
                            {att.type === "file" && <FileText className="size-3 text-blue-600" />}
                            <span className="truncate max-w-[80px] font-medium text-slate-700 text-[10px]">
                              {att.name || att.type}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAttachments((prev) => prev.filter((_, idx) => idx !== i))
                              }
                              className="text-slate-400 hover:text-rose-600 p-0.5 rounded cursor-pointer"
                            >
                              <X className="size-2.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Main Textarea (clean solid black text with @ mention & / command support) */}
                    <div className="flex items-end gap-1 w-full min-w-0">
                      <textarea
                        ref={textareaRef}
                        rows={1}
                        value={inputText}
                        onChange={handleTextInput}
                        onKeyDown={handleKeyDown}
                        onSelect={syncFormatSelection}
                        onMouseUp={syncFormatSelection}
                        onKeyUp={syncFormatSelection}
                        onPaste={handlePaste}
                        placeholder="Message... / for job tags, @ to tag"
                        className="chat-textarea flex-1 min-w-0 bg-transparent text-slate-900 font-medium caret-indigo-600 px-0 py-0 text-xs font-sans leading-normal whitespace-pre-wrap break-words !border-none !outline-none !ring-0 !shadow-none focus:!border-none focus:!outline-none focus:!ring-0 focus:!shadow-none focus-visible:!ring-0 resize-none min-h-[20px] max-h-24 placeholder:text-slate-400"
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
                        title="Formatting, numbered & bulleted lists"
                        aria-label="Toggle text formatting options"
                        className={`size-5.5 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${isManualOpen
                          ? "bg-indigo-100 text-indigo-700"
                          : "text-slate-400 hover:text-indigo-600 hover:bg-slate-200/70"
                          }`}
                      >
                        <ListOrdered className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 2. Apple Circular Send Button - Shifted to left, directly after text box */}
                  <button
                    type="button"
                    onClick={handleSendMessage}
                    disabled={(!inputText.trim() && pendingAttachments.length === 0) || sending}
                    className={`size-8 rounded-full font-bold text-white flex items-center justify-center transition-all shadow-xs shrink-0 cursor-pointer ${(!inputText.trim() && pendingAttachments.length === 0) || sending
                      ? "bg-slate-200 text-slate-400 cursor-not-allowed shadow-none"
                      : "bg-linear-to-tr from-indigo-600 to-blue-600 hover:scale-105 active:scale-95 shadow-indigo-600/30"
                      }`}
                    title="Send message"
                  >
                    {sending ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5 -ml-0.5" />}
                  </button>

                  {/* 3. Attach Button (Paperclip) - Shifted to right */}
                  <button
                    data-attach-btn
                    type="button"
                    onClick={() => setShowAttachMenu((prev) => !prev)}
                    className={`size-8 rounded-full border flex items-center justify-center transition-all cursor-pointer shrink-0 p-0 shadow-2xs ${showAttachMenu
                      ? "bg-indigo-50 border-indigo-300 text-indigo-600 ring-2 ring-indigo-500/20"
                      : "bg-slate-100/90 border-slate-200/80 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600"
                      }`}
                    title="Share File, Image, Contact, or Assign Job"
                  >
                    <Paperclip className="size-3.5" />
                  </button>

                  {/* 4. Mobile Camera Option - Shifted to right */}
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="sm:hidden size-8 rounded-full border border-slate-200/80 bg-slate-100/90 text-indigo-600 hover:bg-indigo-50 flex items-center justify-center transition-all cursor-pointer shrink-0 p-0 shadow-2xs"
                    title="Take photo with camera"
                  >
                    <Camera className="size-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Quick Assign / Tag Modal (for long-press, right-click, or menu) */}
      {taggingMessage && (
        <QuickAssignModal
          key={taggingMessage._id}
          isOpen={!!taggingMessage}
          message={taggingMessage}
          members={members}
          currentUserId={String(currentUserId)}
          currentUserName={user?.name || (currentUserRole === "ADMIN" ? "Administrator" : "Myself")}
          currentUserRole={currentUserRole}
          onClose={() => setTaggingMessage(null)}
          onSaved={handleAssignSaved}
        />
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

      {/* Edit Message Modal (Strict sender only) */}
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
      {/* Full-Screen Image Lightbox Preview Modal */}
      {previewImage && (
        <ImagePreviewModal
          isOpen={Boolean(previewImage)}
          imageUrl={previewImage.url}
          imageName={previewImage.name}
          onClose={() => setPreviewImage(null)}
        />
      )}
    </>
  );
};
