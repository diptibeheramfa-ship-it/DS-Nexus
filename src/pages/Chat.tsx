import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Search,
  X,
  Building2,
  ChevronDown,
  KanbanSquare,
  Pin,
  PinOff,
  Upload,
  Loader2,
  ArrowUp,
} from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../../context/useAuth";
import toast from "react-hot-toast";
import { copyTextToClipboard } from "../utils/clipboardUtils";
import type {
  ChatMessageItem,
  StakeholderMember,
  ChatReplyTo,
} from "../components/chat/types";
import { isWithinEditWindow } from "../components/chat/types";
import { EditMessageModal } from "../components/chat/EditMessageModal";
import { QuickAssignModal } from "../components/chat/QuickAssignModal";
import ImagePreviewModal from "../components/chat/ImagePreviewModal";
import { ChatMessageBubble } from "../components/chat/ChatMessageBubble";
import {
  ChatComposer,
  type ChatComposerHandle,
  type ChatComposerSendPayload,
} from "../components/chat/ChatComposer";
import { useDeletedMessageToast } from "../hooks/useDeletedMessageToast";
import {
  buildDeletedTombstoneMessage,
  computeUpdatedReactions,
  formatChatDateDivider,
  mergeChatMessages,
} from "../utils/chatFormatting";
import { getApiErrorMessage } from "../utils/errorUtils";

const GROUP_WINDOW_MS = 5 * 60 * 1000;

interface GroupChatApiResponse {
  success: boolean;
  incremental?: boolean;
  hasMore?: boolean;
  serverTime?: string;
  messages?: ChatMessageItem[];
  members?: StakeholderMember[];
}

const Chat: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkMsgId = searchParams.get("msg");
  const handledDeepLinkRef = useRef<string | null>(null);
  const currentUserId = user?.userId || user?._id || user?.id;
  const currentUserRole = user?.role || "EMPLOYEE";
  const currentUserName =
    user?.name || (currentUserRole === "ADMIN" ? "Administrator" : "You");

  // Core Thread State
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [members, setMembers] = useState<StakeholderMember[]>([]);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  // Interactive Overlay / Action State
  const [previewImage, setPreviewImage] = useState<{ url: string; name: string } | null>(null);
  const [taggingMessage, setTaggingMessage] = useState<ChatMessageItem | null>(null);
  const [reactingMessageId, setReactingMessageId] = useState<string | null>(null);
  const [activeMenuMsgId, setActiveMenuMsgId] = useState<string | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessageItem | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatReplyTo | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState(0);
  const [showScrollDownBtn, setShowScrollDownBtn] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const composerRef = useRef<ChatComposerHandle>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const initialScrollDoneRef = useRef(false);
  const dragDepthRef = useRef(0);
  const lastServerTimeRef = useRef<string | null>(null);
  const syncInFlightRef = useRef(false);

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

  const handleThreadScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isNearBottomRef.current = distFromBottom < 120;
    setShowScrollDownBtn(distFromBottom > 180);
  }, []);

  const jumpToMessage = useCallback((msgId?: string | null) => {
    if (!msgId) return;
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add(
        "ring-2",
        "ring-indigo-500",
        "ring-offset-2",
        "transition-all",
        "duration-500"
      );
      window.setTimeout(() => {
        el.classList.remove("ring-2", "ring-indigo-500", "ring-offset-2");
      }, 1500);
    }
  }, []);

  // Notify live inside Chat thread when another stakeholder deletes a message
  useDeletedMessageToast({ messages, currentUserId, loading });

  // Incremental delta sync (falls back to latest page when no cursor exists)
  const syncGroupChat = useCallback(async (forceFull = false) => {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    try {
      const since = !forceFull ? lastServerTimeRef.current : null;
      const params: Record<string, string | number> = since
        ? { since }
        : { limit: deepLinkMsgId ? 200 : 80 };

      const res = await api.get<GroupChatApiResponse>("/chat/group", { params });
      if (res.data?.success) {
        const incoming = res.data.messages || [];
        if (since && res.data.incremental) {
          if (incoming.length > 0) {
            setMessages((prev) => mergeChatMessages(prev, incoming));
          }
        } else {
          setMessages((prev) => mergeChatMessages(prev, incoming, { replace: true }));
          if (typeof res.data.hasMore === "boolean") {
            setHasMoreOlder(res.data.hasMore);
          }
        }
        if (Array.isArray(res.data.members)) {
          setMembers(res.data.members);
        }
        if (res.data.serverTime) {
          lastServerTimeRef.current = res.data.serverTime;
        }
      }
    } catch (err: unknown) {
      console.error("Failed to sync group chat:", err);
    } finally {
      syncInFlightRef.current = false;
    }
  }, [deepLinkMsgId]);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get<GroupChatApiResponse>("/chat/group", {
          params: { limit: deepLinkMsgId ? 200 : 80 },
        });
        if (!cancelled && res.data?.success) {
          setMessages(res.data.messages || []);
          setMembers(res.data.members || []);
          setHasMoreOlder(Boolean(res.data.hasMore));
          if (res.data.serverTime) {
            lastServerTimeRef.current = res.data.serverTime;
          }
          window.dispatchEvent(new CustomEvent("DS_CHAT_UNREAD_SYNC", { detail: 0 }));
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
  }, [deepLinkMsgId]);

  // Visibility-aware incremental 3s sync loop
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (!document.hidden) {
        void syncGroupChat(false);
      }
    }, 3000);

    const handleVisibility = () => {
      if (!document.hidden) {
        void syncGroupChat(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [syncGroupChat]);

  const handleLoadOlderMessages = useCallback(async () => {
    if (loadingOlder || !hasMoreOlder || messages.length === 0) return;
    const oldestCreatedAt = messages[0]?.createdAt;
    if (!oldestCreatedAt) return;

    const container = messagesContainerRef.current;
    const prevScrollHeight = container?.scrollHeight || 0;

    try {
      setLoadingOlder(true);
      const res = await api.get<GroupChatApiResponse>("/chat/group", {
        params: { before: oldestCreatedAt, limit: 60 },
      });
      if (res.data?.success) {
        const older = res.data.messages || [];
        if (older.length > 0) {
          setMessages((prev) => mergeChatMessages(prev, older));
          window.requestAnimationFrame(() => {
            if (container) {
              container.scrollTop += container.scrollHeight - prevScrollHeight;
            }
          });
        }
        setHasMoreOlder(Boolean(res.data.hasMore));
      }
    } catch {
      toast.error("Unable to load older messages");
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMoreOlder, loadingOlder, messages]);

  // Scroll cleanly on initial load, or on new messages when already near bottom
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

  // Deep-link from push notification or heads-up toast (/chat?msg=<id>)
  useEffect(() => {
    if (!deepLinkMsgId || messages.length === 0) return;
    if (handledDeepLinkRef.current === deepLinkMsgId) return;

    handledDeepLinkRef.current = deepLinkMsgId;
    const timer = window.setTimeout(() => {
      jumpToMessage(deepLinkMsgId);
      setSearchParams({}, { replace: true });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [deepLinkMsgId, messages.length, jumpToMessage, setSearchParams]);

  // Drag-and-Drop Handlers (forwarded directly to ChatComposer)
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
      void composerRef.current?.attachFiles(files);
    }
  };

  // Send message handler with instant optimistic bubble
  const handleSendMessage = useCallback(
    async (payload: ChatComposerSendPayload) => {
      const tempId = `temp_${Date.now()}`;
      const optimisticMsg: ChatMessageItem = {
        _id: tempId,
        senderId: String(currentUserId || ""),
        senderName: currentUserName,
        senderRole: currentUserRole === "ADMIN" ? "ADMIN" : "EMPLOYEE",
        senderEmail: user?.email,
        senderDepartment: "General",
        conversationId: "ds_nexus_team_group",
        channel: "general",
        recipientId: null,
        message: payload.message,
        tag: payload.tag,
        jobCategory: payload.jobCategory,
        attachments: payload.attachments,
        mentions: payload.mentions,
        assignedTo: payload.assignedTo,
        replyTo: payload.replyTo,
        readBy: [{ userId: String(currentUserId || ""), readAt: new Date().toISOString() }],
        createdAt: new Date().toISOString(),
        isOptimistic: true,
      };

      setMessages((prev) => [...prev, optimisticMsg]);
      window.setTimeout(() => scrollToBottom("smooth"), 40);

      try {
        setSending(true);
        const res = await api.post("/chat/send", {
          conversationId: "ds_nexus_team_group",
          channel: "general",
          message: payload.message,
          tag: payload.tag,
          jobCategory: payload.jobCategory,
          attachments: payload.attachments,
          mentions: payload.mentions,
          assignedTo: payload.assignedTo,
          replyTo: payload.replyTo,
        });

        if (res.data?.success && res.data?.message) {
          const confirmed: ChatMessageItem = res.data.message;
          setMessages((prev) => prev.map((m) => (m._id === tempId ? confirmed : m)));
          if (confirmed.updatedAt) {
            lastServerTimeRef.current = confirmed.updatedAt;
          }
          window.dispatchEvent(new CustomEvent("ADMIN_REMINDER_REFRESH"));
          if (confirmed.assignedTo?.name) {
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
    },
    [currentUserId, currentUserName, currentUserRole, scrollToBottom, user?.email]
  );

  // Stable handlers for memoized ChatMessageBubble rows
  const handleInitiateReply = useCallback((msg: ChatMessageItem) => {
    setReplyingTo({
      messageId: msg._id,
      senderName: msg.senderName,
      senderId: msg.senderId,
      message: msg.message,
      hasAttachment: Boolean(msg.attachments && msg.attachments.length > 0),
      attachmentType: msg.attachments?.[0]?.type || "",
    });
  }, []);

  const handleCancelReply = useCallback(() => {
    setReplyingTo(null);
  }, []);

  const handleCopyMessage = useCallback(async (msg: ChatMessageItem) => {
    const copied = await copyTextToClipboard(msg.message);
    if (copied) {
      toast.success("Message copied");
    } else {
      toast.error("Unable to copy message");
    }
  }, []);

  const handleDeleteMessage = useCallback(
    async (msg: ChatMessageItem) => {
      if (!isWithinEditWindow(msg.createdAt)) {
        toast.error("Messages can only be deleted within 30 minutes of sending.");
        return;
      }
      if (!window.confirm("Are you sure you want to delete this message?")) return;
      try {
        const res = await api.delete(`/chat/messages/${msg._id}`);
        const deletedDoc: ChatMessageItem | undefined = res.data?.deletedMessage;
        setMessages((prev) =>
          prev.map((m) =>
            m._id === msg._id
              ? deletedDoc ||
                buildDeletedTombstoneMessage(m, currentUserId, user?.name || m.senderName)
              : m
          )
        );
        setActiveMenuMsgId(null);
        window.dispatchEvent(new CustomEvent("DOJO_TASKS_REFRESH"));
        toast.success("You deleted this message");
      } catch (err: unknown) {
        toast.error(getApiErrorMessage(err, "Failed to delete message"));
      }
    },
    [currentUserId, user?.name]
  );

  const handleReact = useCallback(
    async (messageId: string, emoji: string) => {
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
        void syncGroupChat(true);
      }
    },
    [currentUserId, syncGroupChat, user?.name]
  );

  const handleTogglePin = useCallback(
    async (targetMsg: ChatMessageItem) => {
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
            prev.map((msg) =>
              msg._id === targetMsg._id ? { ...msg, ...res.data.message } : msg
            )
          );
        }
        toast.success(nextPinned ? "Message pinned" : "Message unpinned");
      } catch (err: unknown) {
        console.error("Failed to toggle pin:", err);
        toast.error("Failed to update pin status");
        void syncGroupChat(true);
      }
    },
    [syncGroupChat, user?.name]
  );

  const handleToggleMenu = useCallback((msgId: string) => {
    setActiveMenuMsgId((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleCloseMenu = useCallback(() => {
    setActiveMenuMsgId(null);
  }, []);

  const handleToggleReactBar = useCallback((msgId: string | null) => {
    setReactingMessageId((prev) => (msgId === null ? null : prev === msgId ? null : msgId));
  }, []);

  const handleOpenDojo = useCallback(() => {
    navigate("/tasks");
  }, [navigate]);

  // Close menus & reaction popups on outside click
  useEffect(() => {
    const handleGlobalPointerDown = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-message-menu]")) {
        setActiveMenuMsgId(null);
      }
      if (!target?.closest("[data-reactions-bar]")) {
        setReactingMessageId(null);
      }
    };

    document.addEventListener("pointerdown", handleGlobalPointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handleGlobalPointerDown, true);
    };
  }, []);

  const onlineCount = useMemo(
    () => members.filter((m) => m.isOnline).length,
    [members]
  );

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

  const groupedByDate = useMemo(() => {
    const groups: Array<{ dateLabel: string; items: ChatMessageItem[] }> = [];
    const indexByLabel = new Map<string, number>();

    filteredMessages.forEach((msg) => {
      const dateLabel = formatChatDateDivider(msg.createdAt);
      const existingIdx = indexByLabel.get(dateLabel);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(msg);
      } else {
        indexByLabel.set(dateLabel, groups.length);
        groups.push({ dateLabel, items: [msg] });
      }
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

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="w-full flex-1 min-h-0 flex flex-col bg-white rounded-3xl shadow-sm border border-slate-200/90 overflow-hidden relative"
    >
      {/* Drag & Drop Any-Document Overlay */}
      {isDraggingFile && (
        <div className="absolute inset-0 z-50 bg-indigo-600/15 border-2 border-dashed border-indigo-500 rounded-3xl flex flex-col items-center justify-center gap-2 pointer-events-none">
          <div className="w-14 h-14 rounded-2xl bg-white shadow-lg flex items-center justify-center text-indigo-600">
            <Upload className="size-7" />
          </div>
          <p className="text-sm font-bold text-indigo-950 bg-white px-4 py-1.5 rounded-full shadow-xs">
            Drop any document, image, or file to attach
          </p>
        </div>
      )}

      {/* 1. Crisp Solid Header */}
      <div className="px-3 sm:px-6 py-2.5 sm:py-3.5 bg-white border-b border-slate-200/80 shrink-0 sticky top-0 z-20">
        {!mobileSearchOpen ? (
          <div className="flex sm:hidden items-center justify-between w-full min-h-[44px]">
            <div className="size-8.5 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Building2 className="size-4" />
            </div>

            <div className="flex-1 min-w-0 flex flex-col items-center justify-center text-center px-2">
              <h1 className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight truncate max-w-[210px] leading-tight">
                DS Nexus Stakeholder Discussion
              </h1>
              <div className="flex items-center justify-center gap-1.5 mt-0.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.2 rounded-full text-[9.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {onlineCount} Online
                </span>
                <span className="text-[9.5px] text-slate-400 font-medium">
                  • {members.length} members
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleOpenDojo}
                className="size-8.5 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 flex items-center justify-center transition-colors cursor-pointer border border-indigo-200"
                title="Open Dojo"
              >
                <KanbanSquare className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(true)}
                className="size-8.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                title="Search messages"
              >
                <Search className="size-3.5 text-slate-500" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex sm:hidden items-center gap-2 w-full min-h-[44px]">
            <div className="relative flex-1 flex items-center bg-slate-100 focus-within:bg-white rounded-full px-3 py-1.5 border border-slate-200 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400">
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

        <div className="hidden sm:flex items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Building2 className="size-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug">
                  DS Nexus Stakeholder Discussion
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  {onlineCount} Online
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                Official collaboration hub for administrators and employees • {members.length} active members
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenDojo}
              className="px-3 py-1.5 rounded-full text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
              title="Open Dojo"
            >
              <KanbanSquare className="size-3.5" />
              <span>Dojo</span>
            </button>
            <div className="relative flex items-center bg-slate-100 hover:bg-slate-200/60 focus-within:bg-white rounded-full px-3.5 py-1.5 border border-slate-200 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400 transition-colors text-xs w-44 sm:w-60">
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

      {/* Pinned Message Banner */}
      {activePinnedMsg && (
        <div
          onClick={() => jumpToMessage(activePinnedMsg._id)}
          className="px-3 sm:px-5 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 cursor-pointer hover:bg-amber-50/40 transition-colors z-10"
          title="Click to jump to pinned message"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1 border-l-[3px] border-amber-500 pl-2.5">
            <Pin className="size-3.5 text-amber-600 rotate-45 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-amber-700 leading-tight">
                <span>Pinned Message</span>
                {pinnedMessages.length > 1 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9.5px] font-mono">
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
              onClick={() => void handleTogglePin(activePinnedMsg)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
              title="Unpin message"
            >
              <PinOff className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Main Message Thread Feed */}
      <div
        ref={messagesContainerRef}
        onScroll={handleThreadScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 sm:px-4 lg:px-5 py-3 sm:py-4 whatsapp-light-canvas relative"
      >
        {/* Load Older Pagination Button */}
        {hasMoreOlder && !searchQuery && (
          <div className="flex justify-center mb-3">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => void handleLoadOlderMessages()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs cursor-pointer disabled:opacity-50 transition-colors"
            >
              {loadingOlder ? (
                <Loader2 className="size-3.5 animate-spin text-indigo-600" />
              ) : (
                <ArrowUp className="size-3.5 text-indigo-600" />
              )}
              <span>{loadingOlder ? "Loading older messages..." : "Load earlier messages"}</span>
            </button>
          </div>
        )}

        {loading && messages.length === 0 ? (
          <div className="space-y-4 py-4 max-w-2xl mx-auto">
            {[false, true, false, false, true].map((alignRight, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2 animate-pulse ${
                  alignRight ? "justify-end" : "justify-start"
                }`}
              >
                {!alignRight && <div className="size-7 rounded-full bg-slate-300/70 shrink-0" />}
                <div
                  className={`rounded-2xl p-3 space-y-2 ${
                    alignRight
                      ? "bg-purple-200/70 w-52 sm:w-64"
                      : "bg-white/90 w-56 sm:w-72"
                  }`}
                >
                  <div className="h-2.5 bg-slate-300/70 rounded w-1/3" />
                  <div className="h-3 bg-slate-300/60 rounded w-5/6" />
                  <div className="h-3 bg-slate-300/50 rounded w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
            <span className="bg-white px-4 py-2 rounded-full border border-slate-200 shadow-2xs">
              {searchQuery
                ? "No messages match your search query."
                : "No messages yet in the group. Start the discussion below!"}
            </span>
          </div>
        ) : (
          groupedByDate.map(({ dateLabel, items }) => (
            <div key={dateLabel}>
              <div className="flex justify-center my-4">
                <span className="bg-white text-slate-600 border border-slate-200/80 text-[10.5px] font-semibold tracking-wider uppercase px-3.5 py-1 rounded-full shadow-2xs">
                  {dateLabel}
                </span>
              </div>

              {items.map((m, idx) => {
                const prev = idx > 0 ? items[idx - 1] : null;
                const next = idx < items.length - 1 ? items[idx + 1] : null;

                const isSamePrev =
                  Boolean(prev) &&
                  !prev!.isDeleted &&
                  !m.isDeleted &&
                  String(prev!.senderId) === String(m.senderId) &&
                  new Date(m.createdAt).getTime() - new Date(prev!.createdAt).getTime() <=
                    GROUP_WINDOW_MS;

                const isSameNext =
                  Boolean(next) &&
                  !next!.isDeleted &&
                  !m.isDeleted &&
                  String(next!.senderId) === String(m.senderId) &&
                  new Date(next!.createdAt).getTime() - new Date(m.createdAt).getTime() <=
                    GROUP_WINDOW_MS;

                const nearBottomInSection = idx >= Math.max(0, items.length - 3);
                const openUpwards = idx >= 2 && nearBottomInSection;

                return (
                  <ChatMessageBubble
                    key={m._id}
                    message={m}
                    members={members}
                    currentUserId={currentUserId}
                    currentUserRole={currentUserRole}
                    isFirstInGroup={!isSamePrev}
                    isLastInGroup={!isSameNext}
                    isMenuOpen={activeMenuMsgId === m._id}
                    isReacting={reactingMessageId === m._id}
                    openUpwards={openUpwards}
                    variant="page"
                    domIdPrefix="msg-"
                    onToggleMenu={handleToggleMenu}
                    onCloseMenu={handleCloseMenu}
                    onToggleReactBar={handleToggleReactBar}
                    onReact={handleReact}
                    onReply={handleInitiateReply}
                    onCopy={handleCopyMessage}
                    onTogglePin={handleTogglePin}
                    onEdit={setEditingMessage}
                    onDelete={handleDeleteMessage}
                    onTagAssign={setTaggingMessage}
                    onPreviewImage={setPreviewImage}
                    onJumpToMessage={jumpToMessage}
                    onOpenDojo={handleOpenDojo}
                  />
                );
              })}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Floating Scroll to Latest Button */}
      {showScrollDownBtn && (
        <button
          type="button"
          onClick={() => scrollToBottom("smooth")}
          title="Jump to latest messages"
          className="absolute right-4 sm:right-6 bottom-20 z-30 size-9 rounded-full bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-lg flex items-center justify-center cursor-pointer transition-transform hover:scale-105 active:scale-95"
        >
          <ChevronDown className="size-4.5" />
        </button>
      )}

      {/* Isolated Memo-Safe Composer */}
      <ChatComposer
        ref={composerRef}
        members={members}
        currentUserId={currentUserId}
        userName={currentUserName}
        currentUserRole={currentUserRole}
        replyingTo={replyingTo}
        onCancelReply={handleCancelReply}
        sending={sending}
        onSend={handleSendMessage}
      />

      {/* Modals */}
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
